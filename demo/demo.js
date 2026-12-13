const listings = document.getElementById("listings");
let nextId = 7;

const addListing = (id, title, price) => {
  const card = document.createElement("article");
  card.className = "listing";
  card.dataset.id = String(id);
  card.innerHTML =
    '<a><div class="picture" aria-hidden="true">⚓</div><div class="copy"><h2></h2><strong></strong><p>Used · Auckland</p></div></a>';
  card.querySelector("a").href = `/item/${id}?utm_source=demo`;
  card.querySelector("h2").textContent = title;
  card.querySelector("strong").textContent = `$${price.toLocaleString()}`;
  listings.append(card);
  return card;
};

[
  [1, "Yamaha 15hp · ready for summer", 1450],
  [2, "Mercury 9.9hp four stroke", 1800],
  [3, "Suzuki 6hp short shaft", 950],
  [4, "Tohatsu 30hp with controls", 2900],
  [5, "Honda 2.3hp portable", 650],
  [6, "Johnson 8hp project motor", 250],
].forEach((item) => addListing(...item));
document.getElementById("more").onclick = () => {
  for (let count = 0; count < 3; count++) {
    const id = nextId++;
    addListing(id, `Fresh arrival · motor ${id}`, 1100 + id * 50);
  }
  document.getElementById("result").textContent =
    "Three new listings appended without a page reload.";
};
document.getElementById("duplicate").onclick = () => {
  addListing(1, "Yamaha 15hp · ready for summer", 1450);
  document.getElementById("result").textContent =
    "Listing 1 appeared again. If ignored, it should disappear.";
};
document.getElementById("recycle").onclick = () => {
  const card = listings.firstElementChild;
  const id = nextId++;
  card.dataset.id = String(id);
  card.querySelector("a").href = `/item/${id}`;
  card.querySelector("h2").textContent =
    `Different listing in a reused card · ${id}`;
  document.getElementById("result").textContent =
    "The first card now represents a new identity. It should be visible.";
};
