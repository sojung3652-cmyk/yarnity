// 가져온 도안 → Yarnity 방식, a photo or scan (Kim: "매번 물어본 뒤 보냄"): a page of a pattern the user already has
// is read by Claude into its rows AS WRITTEN - the labels and the words, never counted, fixed or filled in. The
// counting and the Korean notation are the code's (lib/importRead, on the device), so a row the model misread
// shows up as a count that does not add up.
// Private (Kim: 구매한 도안은 비공개): the page is sent only after the user agreed on screen for this pattern; this
// route keeps nothing - no log, no store - and hands the rows straight back. The key stays on the server.
// Without a key or on any failure the client says so and the pattern stays as it is in 보면서 따라 뜨기 (Rule 6).
import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";

// Haiku, always (Kim: the API cost), as /api/chat and /api/shape
const MODEL = "claude-haiku-5-5";
// a full page of rows is ~40 lines of ~40 tokens; 4096 leaves room so the list is not cut off (Rule 5)
const MAX_TOKENS = 4096;
const MEDIA = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_B64 = 7_000_000;

const TOOL: Anthropic.Tool = {
  name: "rows",
  description: "The pattern's row-by-row instructions on this page, transcribed exactly as printed.",
  input_schema: {
    type: "object",
    properties: {
      start: { type: "string", description: "how the piece starts, as printed (a starting chain, a magic ring), or empty" },
      rows: {
        type: "array",
        description: "every row or round instruction on the page, in order",
        items: {
          type: "object",
          properties: {
            label: { type: "string", description: "the row's label as printed, e.g. '1단', '4~6단', 'Rnd 3', 'Row 2'" },
            text: { type: "string", description: "the instruction after the label, exactly as printed, including any stitch count at its end such as (18코) or (18)" },
          },
          required: ["label", "text"],
        },
      },
      chartOnly: { type: "boolean", description: "true when the page shows only a symbol chart with no written rows" },
    },
    required: ["rows"],
  },
};

const RULES = `You transcribe a page of a crochet or knitting pattern (a photo or a scan) into its row-by-row instructions.
Copy each row's label and instruction exactly as printed, in the language printed: do not translate, correct, complete, count or explain anything, and do not invent rows that are not on the page.
Keep repeat marks and brackets as printed (*, [ ], ( ), { }, x6, 6회 반복) and the stitch count that closes a row.
Skip titles, materials, notes and anything that is not a row instruction. If the page shows only a symbol chart, return no rows and chartOnly true.
Answer only by calling the tool.`;

export function GET() { return Response.json({ available: !!process.env.ANTHROPIC_API_KEY }); }

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "not_configured" }, { status: 503 });
  let body: { image?: { mediaType: string; data: string } };
  try { body = await req.json(); } catch { return Response.json({ error: "bad_request" }, { status: 400 }); }
  const img = body.image;
  if (!img || !MEDIA.has(img.mediaType) || typeof img.data !== "string" || !img.data || img.data.length > MAX_IMAGE_B64) return Response.json({ error: "image_rejected" }, { status: 400 });
  try {
    const res = await new Anthropic().messages.create({
      model: MODEL, max_tokens: MAX_TOKENS, system: RULES,
      tools: [TOOL], tool_choice: { type: "tool", name: "rows" },
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: img.mediaType as "image/jpeg", data: img.data } },
        { type: "text", text: "이 쪽의 단별 설명을 적힌 그대로 옮겨 주십시오." },
      ] }],
    });
    const use = res.content.find(c => c.type === "tool_use");
    if (!use || use.type !== "tool_use") return Response.json({ error: "no_rows" }, { status: 502 });
    // still checked on the client (lib/importRead readAiRows): a cut-off answer keeps the rows that came whole
    return Response.json({ read: use.input, cut: res.stop_reason === "max_tokens" });
  } catch (e) {
    const code = e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError ? "not_granted"
      : e instanceof Anthropic.RateLimitError ? "rate_limited" : "failed";
    return Response.json({ error: code }, { status: 502 });
  }
}
