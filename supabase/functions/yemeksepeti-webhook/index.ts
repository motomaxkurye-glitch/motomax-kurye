import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ service: "MotoMAX Yemeksepeti webhook", ready: true });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const expected = Deno.env.get("YEMEKSEPETI_WEBHOOK_TOKEN") || "";
  const supplied = req.headers.get("authorization") || "";
  if (!expected || supplied !== `Bearer ${expected}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Server configuration missing" }, 503);

  try {
    const raw = await req.text();
    if (raw.length > 1_000_000) return json({ error: "Payload too large" }, 413);
    const event = JSON.parse(raw);
    const externalId = String(event.order_id || event.external_order_id || "");
    if (!externalId) return json({ error: "order_id is required" }, 400);

    const vendorId = String(
      event.client?.store_id ||
      event.client?.id ||
      event.client?.external_partner_config_id ||
      ""
    );
    const supabase = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let businessId: string | null = null;
    if (vendorId) {
      const { data: mapping, error: mappingError } = await supabase
        .from("yemeksepeti_vendor_mappings")
        .select("business_id")
        .eq("vendor_id", vendorId)
        .eq("is_active", true)
        .maybeSingle();
      if (mappingError) throw mappingError;
      businessId = mapping?.business_id ?? null;
    }

    const row = {
      platform: "yemeksepeti",
      external_order_id: externalId,
      vendor_id: vendorId || null,
      business_id: businessId,
      platform_status: String(event.status || "UNKNOWN"),
      order_code: event.order_code ? String(event.order_code) : null,
      transport_type: event.transport_type ? String(event.transport_type) : null,
      order_type: event.order_type ? String(event.order_type) : null,
      payload: event,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("external_platform_orders")
      .upsert(row, { onConflict: "platform,external_order_id" });
    if (error) throw error;

    return json({
      received: true,
      mapped: Boolean(businessId),
      platform: "yemeksepeti",
      external_order_id: externalId,
    }, 202);
  } catch (error) {
    console.error("Yemeksepeti webhook error", error);
    return json({ error: error instanceof Error ? error.message : "Webhook processing failed" }, 500);
  }
});
