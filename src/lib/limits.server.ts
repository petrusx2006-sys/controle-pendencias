import { createHmac } from "node:crypto";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const limits = {
  login: { max: 8, seconds: 900 },
  change: { max: 5, seconds: 900 },
  order: { max: 12, seconds: 600 },
};

export async function allowAttempt(action: keyof typeof limits) {
  const { max, seconds } = limits[action];
  const secret = process.env["SESSION_SECRET"];
  if (!secret) throw new Error("Proteção indisponível.");
  // O proxy Cloudflare fornece o endereço da conexão. Nunca aceitar o IP no corpo do formulário.
  const address = getRequestHeader("cf-connecting-ip") || getRequestIP() || "shared";
  const key = createHmac("sha256", secret)
    .update(action + ":" + address)
    .digest("hex");
  const { data, error } = await supabaseAdmin.rpc("consume_access_limit", {
    _key: key,
    _max: max,
    _seconds: seconds,
  });
  if (error) throw new Error("Não foi possível verificar o limite de tentativas.");
  return data === true;
}
