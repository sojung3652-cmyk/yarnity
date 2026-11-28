// 그려서 만들기 (Kim): Claude reads a sketch of a whole piece (a bag, a pouch...) and returns its shape as
// numbers the pattern engine and the 3D use. The key stays on the server (.env.local -> ANTHROPIC_API_KEY).
// The answer is a forced tool call (structured), still checked on the client (lib/sketchShape readSpec: Rule 5).
// Without a key or on any failure the client keeps the sketch and says so; nothing else depends on this (Rule 6).
import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";

// Haiku, always (Kim: the API cost), as /api/chat
const MODEL = "claude-haiku-5-5";
// the answer is one small object (~250 tokens); 1024 leaves room so it is never cut off (Rule 5)
const MAX_TOKENS = 1024;
const MEDIA = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_B64 = 7_000_000;

const TOOL: Anthropic.Tool = {
  name: "shape",
  description: "The crochet piece the sketch shows, as its maker intends it.",
  input_schema: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["bag", "pouch", "basket", "coaster", "other"], description: "a bag with a handle, a pouch without one, an open basket, a flat coaster or mat" },
      bottom: { type: "string", enum: ["circle", "oval", "rect"], description: "the bottom's outline seen from above (a handbag with a flat base: rect)" },
      widthCm: { type: "number", description: "the body's WIDEST width seen from the front, in cm (estimate from the kind if no size is written: a small handbag ~22, a hobo ~32)" },
      depthCm: { type: "number", description: "front-to-back depth of the bottom in cm (0 when flat)" },
      flat: { type: "boolean", description: "true when the piece has NO bottom depth: front and back lie on each other and meet along the bottom edge, like a flat zip pouch, pencil case, wallet or envelope (crocheted round a starting chain into a flat tube). False only when a base or side panel with real depth shows (a box pouch, a tote with a gusset)" },
      heightCm: { type: "number", description: "height of the body without the handle, in cm" },
      topWidthCm: { type: "number", description: "width of the TOP edge of the body (the opening, where the handle or flap starts), in cm, in the same proportion to widthCm as in the drawing" },
      body: { type: "string", enum: ["straight", "wider", "narrower"], description: "compare the top edge with the bottom edge: 'narrower' when the top edge is shorter than the bottom (a trapezoid handbag), 'wider' when the top edge is longer, 'straight' when about equal" },
      profile: { type: "array", items: { type: "number" }, minItems: 5, maxItems: 9, description: "the FRONT silhouette of the body (without handle and flap): its width at evenly spaced heights from the bottom edge to the top edge, as shares of its widest width (the widest is 1). A box is all ~1; a trapezoid narrowing up goes 1 ... 0.75; a round hobo or bucket that swells and gathers goes e.g. 0.55, 0.85, 1, 1, 0.9, 0.7, 0.45" },
      rounded: { type: "boolean", description: "true when the piece has no hard corners: a curved bottom and soft rounded sides (hobo, half-moon, dumpling, bucket); false for a boxy flat-sided shape" },
      flapColor: { type: "string", description: "the flap's colour as #RRGGBB when it differs from the body" },
      handleColor: { type: "string", description: "the handle's colour as #RRGGBB when it differs from the body" },
      flap: { type: "string", enum: ["none", "half", "square", "triangle"], description: "a flap over the opening and its outline: half (a half-moon / rounded), square, triangle. A flap covers most of the opening's width; a narrow tab or strap with a button is NOT a flap - that is flap none and button true" },
      flapCm: { type: "number", description: "how far the flap reaches down the front, in cm" },
      handles: { type: "integer", enum: [0, 1, 2], description: "0 none, 1 one handle across the top, 2 two handles (front and back)" },
      handleCm: { type: "number", description: "the handle's length in cm" },
      button: { type: "boolean" },
      tab: { type: "boolean", description: "a short narrow strap or loop coming over the rim at the front, its end held by the button (a tab closure); not a flap" },
      buttonX: { type: "number", description: "-1 left .. 0 middle .. 1 right, on the front" },
      buttonY: { type: "number", description: "0 bottom .. 1 top of the body" },
      buttonSizeCm: { type: "number" },
      buttonColor: { type: "string", description: "'gold', 'silver', 'wood' or a hex colour" },
      zipper: { type: "boolean" },
      label: { type: "boolean" },
      bodyColor: { type: "string", description: "the yarn colour as #RRGGBB (from the note or the drawing; omit if none)" },
      colorName: { type: "string", description: "the colour's name in Korean" },
      item: { type: "string", enum: ["minibag", "bucket", "pouch", "basket", "planter", "pencil", "cupholder", "coaster", "scrubber", "trivet", "placemat", "rug", "scarf", "neckwarmer", "headband", "dishcloth", "bookmark", "blanket", "beanie"],
        description: "only when the maker DESCRIBES the piece in words (no drawing): the closest thing this app makes - minibag (a handbag, tote or shoulder bag), bucket (a bucket or drawstring bag), pouch, basket, planter (plant pot cover), pencil (pen holder), cupholder, coaster, scrubber (수세미), trivet (냄비받침), placemat, rug, scarf (목도리), neckwarmer, headband, dishcloth (행주), bookmark, blanket, beanie (모자)" },
      handleStyle: { type: "string", enum: ["cord", "flat", "tube"], description: "how the handle is made when said: cord (thin strands), flat (a wide flat band), tube (a round tube)" },
      summary: { type: "string", description: "one short Korean sentence in 합니다체 describing what was read" },
    },
    required: ["kind", "bottom", "widthCm", "depthCm", "heightCm", "body", "flap", "handles", "button", "summary"],
  },
};

const RULES = `You read a hand-drawn sketch of a piece someone wants to crochet and describe its intended shape for a pattern maker.
Keep the shape the maker meant: proportions, a narrowing or widening body, a flap and its outline, the handle's arc, a button and where it sits.
Lines that are clearly the same edge drawn twice are one edge; a small spiral or circle on a flap is usually a button or clasp.
A pouch that lies flat - front and back meeting at the bottom edge, no base or side panel to be seen, even if it bulges a little when filled - is flat true with depthCm 0; it is NOT a box and NOT an oval bottom. Most crocheted zip pouches, pencil cases and card cases are flat.
A handle is only one that is drawn (a loop or strap above the body): with none drawn, handles is 0. A zip pouch, pencil case, cosmetic pouch or wallet is kind pouch with handles 0 even when it has a zipper pull, a key ring, a charm or a small wrist loop: those are not handles; only a piece made to be carried by a real handle or strap is a bag. A wallet, card case, envelope or anything closed by a flap with no handle is kind pouch.
Lines inside the body (a flap's edge, a V or curve across the front) are a flap or decoration, not the outline: the body's outline is its outermost edge, so a rectangle with a V drawn on it is a box (profile all ~1) with a triangle flap.
Measure the drawing: read the body's outline as widths up its height (profile) - a crocheted bag is worked round by round, so a soft round form (a hobo that swells and gathers into its handle, a half-moon, a dumpling pouch) is a curve, never a box.
The picture may hold several views side by side, named 앞면 (front), 옆면 (side) and 뒷면 (back): the front gives the width and profile, the side the depth and how rounded it is.
Colours: a part filled or drawn in a colour is that part's colour; a black line is only an outline.
The picture may instead be a PHOTO of a real bag or pouch (a shop photo, a finished piece, a picture saved from the web): read the piece itself, not its background, props or the person holding it; leather or fabric pieces are read for their shape only, as if they were to be crocheted. Read its colours from the photo.
Use the maker's note for colours and materials when given. Answer only by calling the tool. The summary is Korean in 합니다체.`;

const WORD_RULES = `Someone describes in words a piece they want to crochet or knit. Choose the closest thing the app makes (item) and lay out its parts for a beginner: the bottom's outline and size, the body's height and silhouette, handles (how many, how long, how made), a flap, a button, a zipper, a label.
Use usual sizes for that kind of piece when none is given, and what they said when they did. A soft round bag gets a profile that swells and gathers and rounded true. One shoulder or cross-body strap is handles 1 (70 to 120cm); two hand handles are handles 2 (about 45cm).
For flat pieces (scarf, blanket, dishcloth, bookmark) widthCm is the width and heightCm the length; for a neckwarmer or headband widthCm is the circumference and heightCm its height.
Only what was asked for: no flap, button, zipper or label unless they mention one. Answer only by calling the tool. The summary is one or two short Korean sentences in 합니다체 saying what you prepared and why.`;

export function GET() { return Response.json({ available: !!process.env.ANTHROPIC_API_KEY }); }

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "not_configured" }, { status: 503 });
  let body: { image?: { mediaType: string; data: string }; note?: string; text?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "bad_request" }, { status: 400 }); }
  // 조립하기: the piece described in words - the same answer, without a picture
  if (typeof body.text === "string" && !body.image) {
    const text = body.text.replace(/[<>]/g, "").trim().slice(0, 400);
    if (!text) return Response.json({ error: "bad_request" }, { status: 400 });
    try {
      const res = await new Anthropic().messages.create({ model: MODEL, max_tokens: MAX_TOKENS, system: WORD_RULES, tools: [TOOL], tool_choice: { type: "tool", name: "shape" },
        messages: [{ role: "user", content: `만들고 싶은 것: ${text}` }] });
      const use = res.content.find(c => c.type === "tool_use");
      if (!use || use.type !== "tool_use") return Response.json({ error: "no_shape" }, { status: 502 });
      return Response.json({ shape: use.input });
    } catch (e) {
      const code = e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError ? "not_granted" : e instanceof Anthropic.RateLimitError ? "rate_limited" : "failed";
      return Response.json({ error: code }, { status: 502 });
    }
  }
  const img = body.image;
  if (!img || !MEDIA.has(img.mediaType) || typeof img.data !== "string" || !img.data || img.data.length > MAX_IMAGE_B64) return Response.json({ error: "image_rejected" }, { status: 400 });
  const note = typeof body.note === "string" ? body.note.replace(/[<>]/g, "").slice(0, 200) : "";
  const client = new Anthropic();
  try {
    const res = await client.messages.create({
      model: MODEL, max_tokens: MAX_TOKENS, system: RULES,
      tools: [TOOL], tool_choice: { type: "tool", name: "shape" },
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: img.mediaType as "image/png", data: img.data } },
        { type: "text", text: note ? `만드는 사람의 메모: ${note}` : "메모 없음" },
      ] }],
    });
    const use = res.content.find(c => c.type === "tool_use");
    if (!use || use.type !== "tool_use") return Response.json({ error: "no_shape" }, { status: 502 });
    return Response.json({ shape: use.input });
  } catch (e) {
    const code = e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError ? "not_granted"
      : e instanceof Anthropic.RateLimitError ? "rate_limited" : "failed";
    return Response.json({ error: code }, { status: 502 });
  }
}
