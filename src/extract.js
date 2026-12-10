// Sends a sign photo (or typed sign text) to Claude and gets back structured
// restrictions matching SIGN_SCHEMA.
import Anthropic from "@anthropic-ai/sdk";
import { SIGN_SCHEMA, SYSTEM_PROMPT } from "./schema.js";

let client; // created on first use so the server can start without a key
export const MODEL = process.env.PARKCHECK_MODEL || "claude-opus-5-5";

// image: { data: base64 string, mediaType: "image/jpeg" | "image/png" | ... }
// text:  sign wording typed by hand, for testing without a photo
export async function readSign({ image, text }) {
  const content = [];
  if (image) {
    content.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
    content.push({ type: "text", text: "Transcribe every parking sign on this pole." });
  } else {
    content.push({ type: "text", text: `Transcribe this parking sign, given as text instead of a photo:\n\n${text}` });
  }

  client ??= new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
    output_config: {
      effort: "medium",
      format: { type: "json_schema", schema: SIGN_SCHEMA },
    },
    // If a safety classifier ever declines, retry server-side on Anthropic's
    // recommended fallback model instead of failing.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined to read this image.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Response was cut off before it finished.");
  }
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new Error("No answer came back from the model.");
  return { ...JSON.parse(textBlock.text), usage: response.usage };
}
