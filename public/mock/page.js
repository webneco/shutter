{
const SHOPS = [
  ["clothes", "Clothes", "Sarees", "Sarees, suits, kurtis, fabric, tailoring"],
  ["jewellery", "Jewellery", "Silver anklets", "Gold, silver, bangles, imitation sets, watches"],
  ["sweets", "Sweets", "Sweets", "Mithai, namkeen, bakery, cakes"],
  ["phones", "Phones and electronics", "Phone repair", "Phones, covers, chargers, repair"],
  ["tea", "Tea, coffee and food", "Filter coffee", "Chai, coffee, snacks, juice, a small eatery"],
  ["bags", "Bags and shoes", "School bags", "School bags, purses, suitcases, footwear"],
  ["general", "Everything else", "Masala", "Grocery, and any goods outside the six"],
];
const SCREENS = [["home", "Home screen"], ["talk", "In the talk"], ["film", "In the video"]];
const DOUBT = {
  clothes: ["भैया, दो बार धोने पर रंग उड़ तो नहीं जाएगा?", "साड़ी का रंग पक्का है?"],
  jewellery: ["भैया, इनमें छोटे घुँघरू गिर तो नहीं जाएँगे?", "चांदी की पायल टिकाऊ है?"],
  sweets: ["भैया, ये लड्डू कितने दिन तक ताज़ा रहेंगे?", "लड्डू कितने दिन चलेंगे?"],
  phones: ["भैया, स्क्रीन बदलने के बाद टच ठीक चलेगा?", "नई स्क्रीन ठीक चलेगी?"],
  tea: ["भैया, इसमें चिकोरी कितनी डालते हो?", "कॉफ़ी में चिकोरी कितनी?"],
  bags: ["भैया, भारी किताबों से चेन तो नहीं टूटेगी?", "बैग की चेन टिकेगी?"],
  general: ["भैया, इस मसाले में मिर्च तेज़ तो नहीं है?", "मसाला कितना तीखा है?"],
};
const el = (id) => document.getElementById(id);
let shop = "clothes", screen = "home";
const img = (kind, view) => `style="background:url(img/${kind}-${view}.webp) 50% 0/100% 100% no-repeat #1b0d08"`;
const ALL = screens(false);
function phoneOf() {
  const [, , goods] = SHOPS.find(([k]) => k === shop), [ask, hook] = DOUBT[shop];
  if (screen === "home") return ALL.home2
    .replace('<div class="bg"></div>', `<div class="bg" ${img(shop, "home")}></div>`)
    .replace(/<div class="box f">\s*<span>[^<]*/, `<div class="box f"><span>${goods}`)
    .replace(/<div class="chips">[\s\S]*?<\/div>/, `<div class="chips">${SHOPS.map(([k, , g]) => `<button class="chip ${k === shop ? "on" : ""}" data-shop="${k}">${g}</button>`).join("")}</div>`);
  if (screen === "talk") return ALL.ask
    .replace('<div class="bg talk"></div>', `<div class="bg" ${img(shop, "talk")}></div>`)
    .replace(/<span class="sg s">[^<]*/, `<span class="sg s">${goods}`).replace(/<p class="cap"><span>[^<]*/, `<p class="cap"><span>${ask}`);
  return `<div class="bg" ${img(shop, "talk")}></div><div class="hook" style="top:40px">${hook}</div><div class="ai" style="top:132px">Customer: AI voice</div><p class="cap" style="top:640px"><span>${ask}</span></p>`;
}
function draw() {
  const at = el("proto").querySelector(".chips")?.scrollLeft ?? 0;
  el("proto").innerHTML = `<div class="ph">${phoneOf()}</div>`;
  const chips = el("proto").querySelector(".chips"); if (chips) chips.scrollLeft = at;
  el("jump").innerHTML = SCREENS.map(([k, l]) => `<button data-screen="${k}" aria-pressed="${k === screen}" class="${k === screen ? "on" : ""}">${l}</button>`).join("") + `<div class="pick" role="group" aria-label="Goods">${SHOPS.map(([k, , g]) => `<button data-shop="${k}" aria-pressed="${k === shop}" class="${k === shop ? "on" : ""}">${g}</button>`).join("")}</div>`;
}
document.addEventListener("click", (e) => {
  const s = e.target.closest("[data-shop]"), v = e.target.closest("[data-screen]"), go = e.target.closest("#proto [data-go]");
  if (s) shop = s.dataset.shop; else if (v) screen = v.dataset.screen;
  else if (go) screen = go.dataset.go === "ask" ? "talk" : /^home/.test(go.dataset.go) ? "home" : screen;
  if (s || v || go) draw();
});
draw();
el("gal").innerHTML = SHOPS.map(([k, name, , what]) => `<figure><img src="img/${k}-shop.webp" alt="The ${name.toLowerCase()} shop" loading="lazy" width="585" height="1040"><figcaption><b>${name}</b>${what}</figcaption></figure>`).join("");
for (const { shop: k } of [{ shop: "jewellery" }, { shop: "sweets" }, { shop: "phones" }, { shop: "tea" }, { shop: "bags" }, { shop: "general" }]) new Image().src = `img/${k}-home.webp`;
}
