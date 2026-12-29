import http from "node:http";

const port = Number(process.env.PORT || 3000);
const cache = new Map();

async function getOutfits(userId) {
  const cached = cache.get(userId);
  if (cached && Date.now() - cached.time < 60000) return cached.data;
  const data = [];
  const seen = new Set();
  const ids = new Set();
  let token = "";
  do {
    const url = new URL("https://avatar.roblox.com/v2/avatar/users/" + userId + "/outfits");
    url.searchParams.set("itemsPerPage", "50");
    url.searchParams.set("isEditable", "true");
    if (token) url.searchParams.set("paginationToken", token);
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("Roblox returned " + response.status);
    const page = await response.json();
    if (!Array.isArray(page.data)) throw new Error("Invalid response");
    for (const item of page.data) {
      if (!item || !Number.isSafeInteger(item.id) || ids.has(item.id)) continue;
      if (item.outfitType && item.outfitType !== "Avatar") continue;
      ids.add(item.id);
      data.push({ id: item.id, name: String(item.name || "Outfit"),
        isEditable: item.isEditable === true, outfitType: item.outfitType || "Avatar" });
    }
    token = typeof page.paginationToken === "string" ? page.paginationToken : "";
    if (token && seen.has(token)) throw new Error("Repeated pagination token");
    if (token) seen.add(token);
  } while (token);
  if (cache.size > 1000) cache.clear();
  cache.set(userId, { time: Date.now(), data });
  return data;
}

http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  const url = new URL(req.url, "http://localhost");
  const id = url.searchParams.get("userId") || "";
  if (req.method !== "GET" || url.pathname !== "/outfits" || !/^[1-9][0-9]{0,15}$/.test(id)) {
    res.writeHead(400).end(JSON.stringify({ error: "Invalid request" }));
    return;
  }
  try {
    const data = await getOutfits(id);
    res.end(JSON.stringify({ data }));
  } catch (error) {
    console.error(error.message);
    res.writeHead(502).end(JSON.stringify({ error: "Outfit lookup failed" }));
  }
}).listen(port, () => console.log("Outfit service listening on " + port));
