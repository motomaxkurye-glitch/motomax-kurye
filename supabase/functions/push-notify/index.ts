import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-motomax-webhook-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@motomax.example";
  if (req.method === "GET") {
    if (!publicKey) return json({ error: "VAPID_PUBLIC_KEY eksik" }, 503);
    return json({ publicKey });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const expected = Deno.env.get("MOTOMAX_WEBHOOK_SECRET") || "";
  if (!expected || req.headers.get("x-motomax-webhook-secret") !== expected) {
    return json({ error: "Unauthorized" }, 401);
  }
  if (!publicKey || !privateKey) return json({ error: "VAPID anahtarları eksik" }, 503);
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  webpush.setVapidDetails(subject, publicKey, privateKey);

  try {
    const payload = await req.json();
    const table = payload.table as string;
    const event = payload.type as string;
    const record = payload.record || payload.new || {};
    const old = payload.old_record || payload.old || {};
    const userIds = new Set<string>();
    let title = "MotoMAX Kurye";
    let body = "Uygulamada yeni bir gelişme var.";
    let target = "./";

    if (table === "orders") {
      const orderNo = record.order_number ? "#MX-" + record.order_number : "Sipariş";
      if (event === "INSERT") {
        title = "MotoMAX · Yeni sipariş";
        body = orderNo + " numaralı yeni sipariş oluşturuldu.";
        const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin").eq("status", "approved");
        admins?.forEach((p: {id:string}) => userIds.add(p.id));
        if (record.business_id) {
          const { data: business } = await supabase.from("businesses").select("profile_id").eq("id", record.business_id).maybeSingle();
          if (business?.profile_id) userIds.add(business.profile_id);
        }
      } else if (event === "UPDATE") {
        if (record.courier_id && record.courier_id !== old.courier_id) {
          title = "MotoMAX · Yeni görev";
          body = orderNo + " numaralı sipariş sana atandı.";
          userIds.add(record.courier_id);
        }
        if (record.status && record.status !== old.status) {
          title = "MotoMAX · Sipariş güncellendi";
          body = orderNo + " · " + (({new:"Kurye bekleniyor",assigned:"Kurye atandı",picked_up:"Kurye teslim aldı",delivered:"Teslim edildi",cancelled:"İptal edildi"} as Record<string,string>)[record.status] || "Sipariş durumu değişti.");
          if (record.business_id) {
            const { data: business } = await supabase.from("businesses").select("profile_id").eq("id", record.business_id).maybeSingle();
            if (business?.profile_id) userIds.add(business.profile_id);
          }
          if (record.courier_id) userIds.add(record.courier_id);
          const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin").eq("status", "approved");
          admins?.forEach((p: {id:string}) => userIds.add(p.id));
        }
      }
    } else if (table === "profiles") {
      if (event === "INSERT") {
        title = "MotoMAX · Yeni başvuru";
        body = (record.role === "courier" ? "Kurye" : "İşletme") + " başvurusu yönetici onayı bekliyor.";
        const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin").eq("status", "approved");
        admins?.filter((p: {id:string}) => p.id !== record.id).forEach((p: {id:string}) => userIds.add(p.id));
      } else if (event === "UPDATE" && record.status !== old.status && record.status === "approved") {
        title = "MotoMAX · Hesabın onaylandı";
        body = "Başvurun onaylandı. Artık MotoMAX uygulamasına giriş yapabilirsin.";
        if (record.id) userIds.add(record.id);
      }
    } else {
      return json({ ignored: true, reason: "Unsupported table" });
    }

    if (!userIds.size) return json({ sent: 0, reason: "No recipients" });
    const { data: subscriptions, error } = await supabase
      .from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id", [...userIds]);
    if (error) throw error;
    const message = JSON.stringify({ title, body, url: target, tag: "motomax-" + table + "-" + (record.id || Date.now()) + "-" + (record.status || event) });
    let sent = 0;
    const expired: string[] = [];
    for (const sub of subscriptions || []) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          message,
          { TTL: 120, urgency: "high" },
        );
        sent++;
      } catch (error) {
        const statusCode = (error as {statusCode?:number}).statusCode;
        if (statusCode === 404 || statusCode === 410) expired.push(sub.endpoint);
        else console.error("Web push failed", statusCode, error);
      }
    }
    if (expired.length) await supabase.from("push_subscriptions").delete().in("endpoint", expired);
    return json({ sent, recipients: userIds.size, removedExpired: expired.length });
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Push error" }, 500);
  }
});
