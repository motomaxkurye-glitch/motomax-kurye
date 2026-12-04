import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Giriş gerekli." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const netgsmUsername = Deno.env.get("NETGSM_USERNAME") || "";
  const netgsmPassword = Deno.env.get("NETGSM_PASSWORD") || "";
  const netgsmSender = Deno.env.get("NETGSM_SENDER") || "";
  const publicUrl = (Deno.env.get("MOTOMAX_PUBLIC_URL") || "").replace(/\/$/, "");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Sunucu Supabase ayarları eksik." }, 503);
  if (!netgsmUsername || !netgsmPassword || !netgsmSender || !publicUrl) {
    return json({ error: "SMS hesabı veya gönderici adı henüz ayarlanmamış." }, 503);
  }

  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(jwt);
  if (authError || !authData.user) return json({ error: "Oturum doğrulanamadı." }, 401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  try {
    const body = await req.json();
    const orderId = String(body?.orderId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(orderId)) return json({ error: "Sipariş bilgisi geçersiz." }, 400);

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("id,role,status").eq("id", authData.user.id).maybeSingle();
    if (profileError || profile?.role !== "business" || profile?.status !== "approved") {
      return json({ error: "Onaylı işletme hesabı gerekli." }, 403);
    }
    const { data: business, error: businessError } = await admin.from("businesses")
      .select("id").eq("profile_id", authData.user.id).maybeSingle();
    if (businessError || !business) return json({ error: "İşletme hesabı bulunamadı." }, 403);

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,business_id,order_number,customer_phone,customer_tracking_token,tracking_sms_sent_at")
      .eq("id", orderId).eq("business_id", business.id).maybeSingle();
    if (orderError || !order) return json({ error: "Sipariş bulunamadı veya erişim izni yok." }, 404);
    if (order.tracking_sms_sent_at) return json({ queued: true, duplicate: true });
    if (!order.customer_tracking_token) return json({ error: "Takip bağlantısı veritabanında oluşturulmamış. SQL kurulumunu çalıştırın." }, 503);

    let phone = String(order.customer_phone || "").replace(/\D/g, "");
    if (phone.startsWith("0090")) phone = phone.slice(2);
    if (phone.startsWith("0")) phone = "90" + phone.slice(1);
    else if (phone.startsWith("5") && phone.length === 10) phone = "90" + phone;
    if (!/^90\d{10}$/.test(phone)) return json({ error: "Müşteri telefon numarası geçerli değil; SMS gönderilmedi." }, 422);

    const tokenResponse = await fetch("https://ext-api.netgsm.com.tr/auth/v3/token", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ username: netgsmUsername, password: netgsmPassword, scope: "sms:send" }),
    });
    const tokenBody = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenBody.access_token) {
      console.error("Netgsm token error", tokenResponse.status, tokenBody.code || tokenBody.error || "unknown");
      return json({ error: "SMS sağlayıcısına giriş yapılamadı. Hesap ve API erişimini kontrol edin." }, 502);
    }

    const trackingUrl = publicUrl + "/customer-track.html?token=" + encodeURIComponent(order.customer_tracking_token);
    const message = "MotoMAX: Siparişiniz alındı. Kurye konumunu teslimatı aldıktan sonra takip edebilirsiniz: " + trackingUrl;
    const smsResponse = await fetch("https://ext-api.netgsm.com.tr/sms/v3/send", {
      method: "POST",
      headers: { "Authorization": "Bearer " + tokenBody.access_token, "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        sender: netgsmSender,
        messages: [{ recipient: "+" + phone, text: message }],
        encoding: "TURKISH",
        appName: "MotoMAX Kurye",
        referenceId: "order-" + order.id,
      }),
    });
    const smsBody = await smsResponse.json().catch(() => ({}));
    if (!smsResponse.ok || Number(smsBody.accepted || 0) < 1) {
      console.error("Netgsm SMS error", smsResponse.status, smsBody.code || smsBody.message || "not accepted");
      return json({ error: "SMS sağlayıcısı mesajı kuyruğa almadı." }, 502);
    }

    await admin.from("orders").update({ tracking_sms_sent_at: new Date().toISOString() })
      .eq("id", order.id).is("tracking_sms_sent_at", null);
    return json({ queued: true, jobId: smsBody.jobId || null });
  } catch (error) {
    console.error("Tracking SMS error", error);
    return json({ error: "Takip SMS'i gönderilemedi." }, 500);
  }
});
