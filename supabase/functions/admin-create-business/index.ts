import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function getDefaultKey(variable: string, legacyVariable: string): string | null {
  const raw = Deno.env.get(variable);
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      if (keys.default) return keys.default;
    } catch {
      return raw;
    }
  }
  return Deno.env.get(legacyVariable) ?? null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizePhone(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (/^05\d{9}$/.test(digits)) return "+9" + digits;
  if (/^5\d{9}$/.test(digits)) return "+90" + digits;
  if (/^905\d{9}$/.test(digits)) return "+" + digits;
  if (/^\+905\d{9}$/.test(raw.replace(/[\s()-]/g, ""))) {
    return raw.replace(/[\s()-]/g, "");
  }
  return null;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return json({ error: "Yalnızca POST kabul edilir." }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Yönetici oturumu bulunamadı." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = getDefaultKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  const serviceRoleKey = getDefaultKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Supabase sunucu anahtarları bulunamadı. Supabase Edge Functions ayarlarını kontrol edin." }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Yönetici oturumu geçersiz." }, 401);

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: profile, error: profileError } = await userClient
    .from("profiles")
    .select("role,status")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("admin-create-business profile check failed", profileError.code, profileError.message);
    return json({ error: `Yönetici profili okunamadı (kod: ${profileError.code ?? "bilinmiyor"}).` }, 500);
  }
  if (profile?.role !== "admin" || profile.status !== "approved") {
    return json({ error: "Bu işlem yalnızca onaylı yönetici hesabına açıktır." }, 403);
  }

  let body: { business_name?: unknown; business_address?: unknown; business_latitude?: unknown; business_longitude?: unknown; full_name?: unknown; phone?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Form bilgileri okunamadı." }, 400);
  }

  const businessName = String(body.business_name ?? "").trim();
  const address = String(body.business_address ?? "").trim();
  const fullName = String(body.full_name ?? "").trim();
  const phone = normalizePhone(body.phone);
  const password = String(body.password ?? "");
  const latitude = Number(body.business_latitude);
  const longitude = Number(body.business_longitude);
  if (businessName.length < 2 || businessName.length > 160) return json({ error: "İşletme adı 2–160 karakter olmalıdır." }, 400);
  if (address.length < 5 || address.length > 500) return json({ error: "İşletme adresi 5–500 karakter olmalıdır." }, 400);
  if (fullName.length < 2 || fullName.length > 120) return json({ error: "Yetkili adı 2–120 karakter olmalıdır." }, 400);
  if (!phone) return json({ error: "Telefonu 05xxxxxxxxx biçiminde girin." }, 400);
  if (password.length < 8 || password.length > 72) return json({ error: "Şifre 8–72 karakter olmalıdır." }, 400);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return json({ error: "İşletme konumunu haritadan seçin." }, 400);

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    phone,
    password,
    phone_confirm: true,
    user_metadata: {
      account_type: "business",
      full_name: fullName,
      business_name: businessName,
      business_address: address,
    },
  });
  if (createError || !created.user) {
    const message = createError?.message ?? "İşletme hesabı oluşturulamadı.";
    const status = /already|exists|duplicate/i.test(message) ? 409 : 400;
    return json({ error: status === 409 ? "Bu telefon numarası zaten kayıtlı." : message }, status);
  }

  const { error: locationError } = await adminClient
    .from("businesses")
    .update({ latitude, longitude })
    .eq("profile_id", created.user.id);
  if (locationError) {
    console.error("admin-create-business location save failed", locationError.code, locationError.message);
    await adminClient.auth.admin.deleteUser(created.user.id);
    return json({ error: "İşletme konumu kaydedilemedi. Veritabanı konum güncellemesini kontrol edin." }, 500);
  }

  const { error: approvalError } = await userClient.rpc("admin_review_application", {
    p_profile_id: created.user.id,
    p_decision: "approved",
  });
  if (approvalError) {
    console.error("admin-create-business approval failed", approvalError.code, approvalError.message);
    await adminClient.auth.admin.deleteUser(created.user.id);
    return json({ error: `İşletme profili onaylanamadı (kod: ${approvalError.code ?? "bilinmiyor"}).` }, 500);
  }

  return json({
    success: true,
    business: { id: created.user.id, business_name: businessName, full_name: fullName, phone, address, latitude, longitude },
  }, 201);
});
