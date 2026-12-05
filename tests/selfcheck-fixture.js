/* Wise Cart self-check fixture — the invented example data that tests/app-selfcheck.js
   asserts on. Not loaded by index.html; the live data is data/seed.js. Every product, price,
   basket and purchase here is made up. Change it only together with the checks.

   Shape
   -----
   products   : [{ id, name, category, unit, amount, notes, link, best, updated }]
   variations : [{ id, product, name, brand, pack, unit, notes }]
   versions   : [{ id, product, label, date, notes }]
   prices     : [{ id, product, variation, version, market, date, price, pack, unit, notes }]
   baskets    : [{ id, name, days, store, notes, items: [{ product, amount, variation }], updated }]
   entries    : [{ id, date, store, product, name, category, qty, amount, notes }]

*/
window.MM_SEED = {
  "products": [
    {
      "id": "p-oat",
      "name": "Oat milk",
      "category": "Dairy alternatives",
      "unit": "l",
      "amount": 1,
      "notes": "Example row. Barista version only — the plain one splits in coffee.",
      "link": "",
      "best": "",
      "updated": "2026-09-22"
    },
    {
      "id": "p-eggs",
      "name": "Eggs, free range",
      "category": "Dairy & eggs",
      "unit": "piece",
      "amount": 10,
      "notes": "Example row. Compared per egg, so a 10-pack and a 15-pack sit on one scale.",
      "link": "",
      "best": "",
      "updated": "2026-09-22"
    },
    {
      "id": "p-coffee",
      "name": "Ground coffee",
      "category": "Coffee & tea",
      "unit": "kg",
      "amount": 0.5,
      "notes": "Example row. Priced per kg: the 500 g bags hide a wide spread.",
      "link": "",
      "best": "",
      "updated": "2026-09-21"
    }
  ],
  "variations": [
    { "id": "v-oat-pirkka", "product": "p-oat", "name": "Pirkka oat drink 1 l", "brand": "Pirkka", "pack": 1, "unit": "l", "notes": "" },
    { "id": "v-oat-kotimaista", "product": "p-oat", "name": "Kotimaista oat drink 1 l", "brand": "Kotimaista", "pack": 1, "unit": "l", "notes": "" },
    { "id": "v-oat-oatly", "product": "p-oat", "name": "Oatly Barista 1 l", "brand": "Oatly", "pack": 1, "unit": "l", "notes": "The one that steams properly" },
    { "id": "v-eggs-kotimaista", "product": "p-eggs", "name": "Kotimaista free range 10", "brand": "Kotimaista", "pack": 10, "unit": "piece", "notes": "" },
    { "id": "v-eggs-pirkka", "product": "p-eggs", "name": "Pirkka free range 10", "brand": "Pirkka", "pack": 10, "unit": "piece", "notes": "" },
    { "id": "v-eggs-freeway", "product": "p-eggs", "name": "Freeway eggs 10", "brand": "Freeway", "pack": 10, "unit": "piece", "notes": "Lidl only" },
    { "id": "v-cof-juhla", "product": "p-coffee", "name": "Juhla Mokka 500 g", "brand": "Paulig", "pack": 0.5, "unit": "kg", "notes": "" },
    { "id": "v-cof-pirkka", "product": "p-coffee", "name": "Pirkka Fairtrade 500 g", "brand": "Pirkka", "pack": 0.5, "unit": "kg", "notes": "" },
    { "id": "v-cof-xtra", "product": "p-coffee", "name": "Xtra ground coffee 500 g", "brand": "Xtra", "pack": 0.5, "unit": "kg", "notes": "" }
  ],
  "versions": [
    { "id": "ve-oat-2025", "product": "p-oat", "label": "1 l carton (2025)", "date": "2025-01-15", "notes": "First rows recorded" },
    { "id": "ve-oat-2026", "product": "p-oat", "label": "2026 recipe", "date": "2026-03-01", "notes": "Thicker, new carton — old prices are history" },
    { "id": "ve-cof-2025", "product": "p-coffee", "label": "Ground, 500 g bag", "date": "2025-06-01", "notes": "" },
    { "id": "ve-cof-2026", "product": "p-coffee", "label": "2026 roast", "date": "2026-01-20", "notes": "" }
  ],
  "prices": [
    { "id": "r1", "product": "p-oat", "variation": "v-oat-pirkka", "version": "ve-oat-2026", "market": "Lidl", "date": "2026-09-22", "price": 1.19, "pack": 1, "unit": "l", "notes": "" },
    { "id": "r2", "product": "p-oat", "variation": "v-oat-pirkka", "version": "ve-oat-2026", "market": "K-Citymarket", "date": "2026-09-20", "price": 1.35, "pack": 1, "unit": "l", "notes": "" },
    { "id": "r3", "product": "p-oat", "variation": "v-oat-pirkka", "version": "ve-oat-2025", "market": "Lidl", "date": "2026-02-10", "price": 1.25, "pack": 1, "unit": "l", "notes": "Old carton — kept as history, never compared" },
    { "id": "r4", "product": "p-oat", "variation": "v-oat-kotimaista", "version": "ve-oat-2026", "market": "Prisma", "date": "2026-09-21", "price": 1.29, "pack": 1, "unit": "l", "notes": "" },
    { "id": "r5", "product": "p-oat", "variation": "v-oat-oatly", "version": "ve-oat-2026", "market": "K-Citymarket", "date": "2026-09-20", "price": 2.49, "pack": 1, "unit": "l", "notes": "" },
    { "id": "r6", "product": "p-eggs", "variation": "v-eggs-freeway", "version": "", "market": "Lidl", "date": "2026-09-22", "price": 2.99, "pack": 10, "unit": "piece", "notes": "" },
    { "id": "r7", "product": "p-eggs", "variation": "v-eggs-kotimaista", "version": "", "market": "Prisma", "date": "2026-09-21", "price": 3.29, "pack": 10, "unit": "piece", "notes": "" },
    { "id": "r8", "product": "p-eggs", "variation": "v-eggs-kotimaista", "version": "", "market": "Prisma", "date": "2026-08-21", "price": 2.99, "pack": 10, "unit": "piece", "notes": "August price — the September row supersedes it" },
    { "id": "r9", "product": "p-eggs", "variation": "v-eggs-pirkka", "version": "", "market": "K-Citymarket", "date": "2026-09-20", "price": 3.49, "pack": 10, "unit": "piece", "notes": "" },
    { "id": "r10", "product": "p-coffee", "variation": "v-cof-xtra", "version": "ve-cof-2026", "market": "Prisma", "date": "2026-09-21", "price": 5.49, "pack": 0.5, "unit": "kg", "notes": "" },
    { "id": "r11", "product": "p-coffee", "variation": "v-cof-pirkka", "version": "ve-cof-2026", "market": "K-Citymarket", "date": "2026-09-20", "price": 5.99, "pack": 0.5, "unit": "kg", "notes": "" },
    { "id": "r12", "product": "p-coffee", "variation": "v-cof-juhla", "version": "ve-cof-2026", "market": "K-Citymarket", "date": "2026-09-20", "price": 7.49, "pack": 0.5, "unit": "kg", "notes": "" }
  ],
  "baskets": [
    {
      "id": "b-weekly",
      "name": "Weekly basics",
      "days": 7,
      "store": "",
      "notes": "Example basket. Coffee is cheapest at Prisma, and Lidl does not carry it at all — so a Lidl run covers two of the three lines and buys the coffee elsewhere.",
      "items": [
        { "product": "p-oat", "amount": 4, "variation": "" },
        { "product": "p-eggs", "amount": 12, "variation": "" },
        { "product": "p-coffee", "amount": 0.75, "variation": "" }
      ],
      "updated": "2026-09-22"
    }
  ],
  "entries": [
    { "id": "e1", "date": "2026-10-08", "store": "Lidl", "product": "p-oat", "name": "", "category": "", "qty": 2, "amount": 2.38, "notes": "Example purchase — logged spend, not a quoted price" },
    { "id": "e2", "date": "2026-10-08", "store": "Lidl", "product": "p-eggs", "name": "", "category": "", "qty": 1, "amount": 2.99, "notes": "" },
    { "id": "e3", "date": "2026-10-05", "store": "Prisma", "product": "p-coffee", "name": "", "category": "", "qty": 1, "amount": 5.49, "notes": "" },
    { "id": "e4", "date": "2026-10-04", "store": "K-Citymarket", "product": "", "name": "Dishwasher tablets", "category": "Household", "qty": 1, "amount": 8.9, "notes": "Example spend with no product link — still counted everywhere money is summed" },
    { "id": "e5", "date": "2026-10-01", "store": "Lidl", "product": "p-oat", "name": "", "category": "", "qty": 1, "amount": 1.19, "notes": "" },
    { "id": "e6", "date": "2026-09-28", "store": "Prisma", "product": "p-eggs", "name": "", "category": "", "qty": 1, "amount": 3.29, "notes": "Last month — shows the By month bar and All time" }
  ]
};

