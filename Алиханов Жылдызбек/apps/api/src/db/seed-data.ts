/**
 * Демо маалымат (dev үчүн). Ресторандар ойдон чыгарылган — чыныгы ресторандар
 * кошулганда булар өчүрүлөт.
 *
 * Сүрөттөр: Unsplash (https://unsplash.com/license) — бекер колдонууга уруксат берилген.
 * Ар бир сүрөттүн булагы ID боюнча табылат: https://unsplash.com/photos/<page-id>
 *
 * Демо аккаунттар:
 *   0700 000 000 / demo1234 — платформа админи (superadmin)
 *   0700 000 001 / demo1234 — «Жайлоо Ашкананын» ээси (ресторан панели)
 */
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { hashPassword } from "../lib/password.js";
import type { Category, Feature, TableZone } from "@ajybek/shared";
import type { DB } from "./client.js";
import { diningTables, menuItems, restaurantStaff, restaurants, users } from "./schema.js";

/** Unsplash сүрөтү. Өлчөмдү фронт өзү кошот (?w=...). */
const U = (id: string) => `https://images.unsplash.com/photo-${id}`;

const PHOTO = {
  lanternsInterior: U("1544880665-abed6125538b"), // gf_FM7eNJSw — Rosie Sun
  kebabPlate: U("1698761098082-2b521d960984"), // n9fk98qHCpI — Dad Hotel
  dumplings: U("1534422298391-e4f8c172dddb"), // LR559Dcst70 — Abhishek Sanwa Limbu
  patioDusk: U("1764099362403-16ee561b079a"), // dTvpNKlOGt4 — Karwin Luo
  steakDinner: U("1432139509613-5c4255815697"), // auIbTAcSH6E
  steakWine: U("1683315446874-e6a629087ef8"), // anwDgZD64Rs — David Foodphototasty
  sushiPhiladelphia: U("1729698597333-358449c1d0e8"), // TKXhNxXZkd4 — Karyna Panchenko
  sushiPlate: U("1667510293794-d3b02072d154"), // sZZntzJO7a0 — KJ Ye
  sushiSauce: U("1712725214706-e564b8dd1bbe"), // d4b1FjaLyaI — susu jang
  cafeInterior: U("1778142375628-73010ebde16a"), // 6lpikFFzyd4 — Aleksandra Dementeva
  cappuccino: U("1673568438355-6136a2034d4b"), // 8ycx27ysKxo — Marko Stamenkovic
  cafeBooks: U("1669711559455-b9039250a6d8"), // tONPDJsCh6o — Anastasia Prokipchuk
  barBottles: U("1760982192590-de2b005bb4d5"), // aHDZ3pzo3S0 — Jazmin Wong
  cocktail: U("1638884890569-b9af6dd7bbd8"), // 0DgZCy1hi5o — Ambitious Studio
  loungeView: U("1570560258879-af7f8e1447ac"), // WWST6E8LxeE
  pizzaSlice: U("1762631176795-d500f0472051"), // HKEDfmcOBtA — joe boshra
  pizzaBasil: U("1604068549290-dea0e4a305ca"), // zTxiTnTag78 — amirali mirhashemian
  diningRoom: U("1656697363968-c91520a6e84c"), // B9ir9qCmwY8 — Luna Zhang
};

interface MenuSeed {
  c: string; // категория
  n: string; // аты
  p: number; // баасы (сом)
  d?: string; // сыпаттама
  img?: string;
  hit?: boolean; // популярдуу
}

interface SeedRestaurant {
  slug: string;
  name: string;
  emoji: string;
  category: Category;
  cuisine: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  priceLevel: number;
  features: Feature[];
  openTime: string;
  closeTime: string;
  autoConfirm: boolean;
  description: string;
  images: string[];
  tables: [string, number, TableZone][];
  menu: MenuSeed[];
}

const R: SeedRestaurant[] = [
  {
    slug: "jailoo",
    name: "Жайлоо Ашкана",
    emoji: "🥘",
    category: "national",
    cuisine: "Кыргыз жана Борбордук Азия ашканасы",
    district: "Борбор",
    address: "Чүй пр., 120 (демо)",
    lat: 42.8765,
    lng: 74.6037,
    priceLevel: 2,
    features: ["halal", "kids", "card_payment", "vip_room", "parking"],
    openTime: "10:00",
    closeTime: "23:00",
    autoConfirm: false,
    description:
      "Үй-бүлөлүк кыргыз ашканасы: бешбармак, кол менен тартылган лагман, тандырдан жаңы чыккан нан жана көмүргө бышкан шашлык. Той жана топтор үчүн өзүнчө «Боз үй» бөлмөсү бар.",
    images: [PHOTO.lanternsInterior, PHOTO.kebabPlate, PHOTO.dumplings],
    tables: [["1", 2, "window"], ["2", 2, "window"], ["3", 4, "hall"], ["4", 4, "hall"], ["5", 6, "hall"], ["Боз үй", 12, "vip"]],
    menu: [
      { c: "Ысык тамак", n: "Бешбармак", p: 650, d: "Жылкы жана кой эти, колдо жайылган камыр, сорпо менен", hit: true },
      { c: "Ысык тамак", n: "Манты (5 даана)", p: 380, d: "Кой эти жана пияз, буу менен бышкан", img: PHOTO.dumplings, hit: true },
      { c: "Ысык тамак", n: "Лагман", p: 350, d: "Колдо тартылган кесме, уй эти, жашылча" },
      { c: "Ысык тамак", n: "Ашлям-фу", p: 180, d: "Каракол стилиндеги муздак кесме" },
      { c: "Ысык тамак", n: "Плов", p: 420, d: "Казанда бышкан, сабиз жана нокот менен" },
      { c: "Шашлык", n: "Кой шашлык", p: 290, d: "Көмүргө бышкан, пияз жана сумах менен", img: PHOTO.kebabPlate, hit: true },
      { c: "Шашлык", n: "Тоок шашлык", p: 230 },
      { c: "Шорпо", n: "Шорпо", p: 380, d: "Кой эти, картошка, сабиз" },
      { c: "Шорпо", n: "Кесме", p: 280, d: "Үй кесмеси, уй эти" },
      { c: "Салат", n: "Ачык-чучук", p: 150, d: "Помидор, пияз, калемпир" },
      { c: "Нан", n: "Тандыр нан", p: 60 },
      { c: "Нан", n: "Боорсок", p: 120 },
      { c: "Суусундук", n: "Кымыз (0,5 л)", p: 150 },
      { c: "Суусундук", n: "Кара чай чайнекте", p: 120 },
    ],
  },
  {
    slug: "terrace-42",
    name: "Терраса 42",
    emoji: "🌿",
    category: "european",
    cuisine: "Европа, гриль",
    district: "Асанбай",
    address: "Ахунбаев к., 42 (демо)",
    lat: 42.8213,
    lng: 74.6245,
    priceLevel: 3,
    features: ["terrace", "wifi", "live_music", "card_payment", "parking"],
    openTime: "12:00",
    closeTime: "01:00",
    autoConfirm: true,
    description:
      "Тоолор көрүнгөн ачык терраса, жылыткычтар жана фонарлар. Стейктер жыгач көмүрдө бышат. Жума жана ишемби күндөрү жандуу музыка.",
    images: [PHOTO.patioDusk, PHOTO.steakDinner, PHOTO.steakWine],
    tables: [["T1", 2, "terrace"], ["T2", 2, "terrace"], ["T3", 4, "terrace"], ["H1", 4, "hall"], ["H2", 6, "hall"], ["VIP", 10, "vip"]],
    menu: [
      { c: "Гриль", n: "Рибай стейк (300 г)", p: 1890, d: "Medium rare сунушталат, соус өз тандооңуз боюнча", img: PHOTO.steakWine, hit: true },
      { c: "Гриль", n: "Филе миньон", p: 2100, d: "Брокколи жана демиглас соусу менен", img: PHOTO.steakDinner, hit: true },
      { c: "Гриль", n: "Тоок кебаб", p: 590 },
      { c: "Гриль", n: "Лосось гриль", p: 1350, d: "Лимон-майлуу соус, жашылчалар" },
      { c: "Паста", n: "Карбонара", p: 520 },
      { c: "Паста", n: "Козу карын менен феттучини", p: 560 },
      { c: "Салат", n: "Цезарь тоок менен", p: 450 },
      { c: "Салат", n: "Буррата жана помидор", p: 690 },
      { c: "Десерт", n: "Нью-Йорк чизкейк", p: 340 },
      { c: "Десерт", n: "Шоколад фондан", p: 390, d: "Ваниль балмуздагы менен" },
      { c: "Суусундук", n: "Үй лимонады (1 л)", p: 420 },
    ],
  },
  {
    slug: "kumush-sushi",
    name: "Күмүш Суши",
    emoji: "🍣",
    category: "asian",
    cuisine: "Жапон, паназия",
    district: "Филармония",
    address: "Манас пр., 7 (демо)",
    lat: 42.8742,
    lng: 74.5886,
    priceLevel: 3,
    features: ["wifi", "card_payment", "kids"],
    openTime: "11:00",
    closeTime: "23:30",
    autoConfirm: false,
    description: "Күн сайын жаңы келген балыктан суши жана роллдор. Ачык ашкана: шеф даярдап жатканын көрүп отурасыз.",
    images: [PHOTO.sushiPhiladelphia, PHOTO.sushiPlate, PHOTO.sushiSauce],
    tables: [["1", 2, "hall"], ["2", 2, "window"], ["3", 4, "hall"], ["4", 4, "window"], ["5", 8, "hall"]],
    menu: [
      { c: "Роллдор", n: "Филадельфия", p: 690, d: "Лосось, крем-сыр, бадыраң", img: PHOTO.sushiPhiladelphia, hit: true },
      { c: "Роллдор", n: "Калифорния", p: 590, d: "Краб, авокадо, тобико" },
      { c: "Роллдор", n: "Дракон", p: 790, d: "Угорь, авокадо, унаги соусу", img: PHOTO.sushiSauce, hit: true },
      { c: "Роллдор", n: "Темпура ролл", p: 620 },
      { c: "Суши сет", n: "«Күмүш» сети (32 даана)", p: 2490, d: "2–3 кишиге", img: PHOTO.sushiPlate, hit: true },
      { c: "Ысык", n: "Тонкоцу рамен", p: 520 },
      { c: "Ысык", n: "Тоок менен вок", p: 450 },
      { c: "Ысык", n: "Мисо шорпо", p: 220 },
      { c: "Суусундук", n: "Жашыл чай", p: 150 },
    ],
  },
  {
    slug: "archa-coffee",
    name: "Арча Кофе",
    emoji: "☕",
    category: "coffee",
    cuisine: "Кофе, десерттер, эртең мененки тамак",
    district: "Ош базар",
    address: "Токтогул к., 89 (демо)",
    lat: 42.8701,
    lng: 74.5762,
    priceLevel: 1,
    features: ["wifi", "kids", "card_payment"],
    openTime: "08:00",
    closeTime: "22:00",
    autoConfirm: true,
    description: "Тынч кофейня: жергиликтүү бышырылган кофе даны, үйдө жасалган десерттер, китеп текчелери жана иштөөгө ыңгайлуу столдор.",
    images: [PHOTO.cafeInterior, PHOTO.cappuccino, PHOTO.cafeBooks],
    tables: [["1", 2, "window"], ["2", 2, "window"], ["3", 2, "hall"], ["4", 4, "hall"]],
    menu: [
      { c: "Кофе", n: "Капучино", p: 220, img: PHOTO.cappuccino, hit: true },
      { c: "Кофе", n: "Флэт уайт", p: 240 },
      { c: "Кофе", n: "Раф ванилдик", p: 260 },
      { c: "Кофе", n: "Эспрессо", p: 150 },
      { c: "Кофе", n: "V60 фильтр", p: 280, d: "Күндүн дааны" },
      { c: "Эртең мененки тамак", n: "Сырники", p: 320, d: "Каймак жана кулпунай джемы менен", hit: true },
      { c: "Эртең мененки тамак", n: "Бенедикт жумуртка", p: 390 },
      { c: "Десерт", n: "Медовик", p: 260 },
      { c: "Десерт", n: "Круассан бадам менен", p: 210 },
      { c: "Суусундук", n: "Матча латте", p: 280 },
    ],
  },
  {
    slug: "ordo-lounge",
    name: "Ордо Лаунж",
    emoji: "🌙",
    category: "lounge",
    cuisine: "Лаунж, коктейлдер, кечки ашкана",
    district: "Жал",
    address: "Мкр Жал, 23 (демо)",
    lat: 42.8305,
    lng: 74.5634,
    priceLevel: 3,
    features: ["live_music", "vip_room", "parking", "card_payment"],
    openTime: "16:00",
    closeTime: "02:00",
    autoConfirm: false,
    description: "Кечки эс алуу үчүн: жумшак жарык, DJ-сеттер, авторлук коктейлдер жана 12 кишилик өзүнчө VIP бөлмөлөр.",
    images: [PHOTO.barBottles, PHOTO.cocktail, PHOTO.loungeView],
    tables: [["D1", 4, "hall"], ["D2", 6, "hall"], ["D3", 6, "hall"], ["VIP-1", 10, "vip"], ["VIP-2", 12, "vip"]],
    menu: [
      { c: "Коктейлдер", n: "Ордо сигнатуралык", p: 590, d: "Алкоголсуз: облепиха, розмарин, тоник", img: PHOTO.cocktail, hit: true },
      { c: "Коктейлдер", n: "Мохито (алкоголсуз)", p: 450 },
      { c: "Коктейлдер", n: "Ягода лимонад (1 л)", p: 450 },
      { c: "Тамак", n: "Ассорти закускалар", p: 1200, d: "4–6 кишиге", hit: true },
      { c: "Тамак", n: "Тоок канаттары BBQ", p: 590 },
      { c: "Тамак", n: "Картошка фри трюфель менен", p: 390 },
      { c: "Десерт", n: "Мөмө табагы", p: 890 },
      { c: "Чай", n: "Масала чай", p: 350 },
    ],
  },
  {
    slug: "mira-bistro",
    name: "Мира Бистро",
    emoji: "🍕",
    category: "cafe",
    cuisine: "Пицца, бургер, кафе",
    district: "Аламедин базар",
    address: "Жибек Жолу пр., 300 (демо)",
    lat: 42.8846,
    lng: 74.6301,
    priceLevel: 1,
    features: ["halal", "kids", "wifi"],
    openTime: "09:00",
    closeTime: "23:00",
    autoConfirm: true,
    description: "Демократиялык баадагы кафе: таш мешке бышкан пицца, жаңы бургерлер жана балдар бурчу. Үй-бүлө жана студенттер үчүн ыңгайлуу.",
    images: [PHOTO.pizzaSlice, PHOTO.pizzaBasil, PHOTO.diningRoom],
    tables: [["1", 2, "hall"], ["2", 4, "hall"], ["3", 4, "hall"], ["4", 6, "hall"], ["5", 4, "window"]],
    menu: [
      { c: "Пицца", n: "Маргарита", p: 450, d: "Томат соусу, моцарелла, райхан", img: PHOTO.pizzaBasil, hit: true },
      { c: "Пицца", n: "Пепперони (халал)", p: 550, img: PHOTO.pizzaSlice, hit: true },
      { c: "Пицца", n: "Төрт сыр", p: 590 },
      { c: "Пицца", n: "BBQ тоок", p: 560 },
      { c: "Бургер", n: "Классик бургер", p: 390, d: "Уй эти, чеддер, үй соусу" },
      { c: "Бургер", n: "Тоок бургер", p: 350 },
      { c: "Кошумча", n: "Картошка фри", p: 160 },
      { c: "Балдар үчүн", n: "Мини-пицца + шире", p: 290 },
      { c: "Суусундук", n: "Компот", p: 90 },
      { c: "Суусундук", n: "Милкшейк", p: 220 },
    ],
  },
];

export const DEMO_PASSWORD = "demo1234";
const DEMO_PHONES = ["+996700000000", "+996700000001"];

/** Демо аккаунттарга пароль коёт (мурунку версиянын базасында пароль жок болчу) */
async function ensureDemoPasswords(db: DB) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db.update(users).set({ passwordHash }).where(and(inArray(users.phone, DEMO_PHONES), isNull(users.passwordHash)));
}

export async function seedIfEmpty(db: DB) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(restaurants);
  if (n > 0) {
    await syncDemoContent(db);
    await ensureDemoPasswords(db);
    return false;
  }
  await seed(db);
  await ensureDemoPasswords(db);
  return true;
}

const menuRows = (restaurantId: string, menu: MenuSeed[]) =>
  menu.map((m, sort) => ({
    restaurantId,
    category: m.c,
    name: m.n,
    price: m.p,
    description: m.d ?? null,
    image: m.img ?? null,
    isPopular: m.hit ?? false,
    sort,
  }));

/**
 * Мурунку версиядан калган базаны жаңыртат: демо ресторандардын сүрөттөрүн,
 * сыпаттамасын жана менюсун учурдагы версияга келтирет (брондорго тийбейт).
 * Dev режиминде гана чакырылат.
 */
export async function syncDemoContent(db: DB) {
  const existing = await db.select().from(restaurants).where(inArray(restaurants.slug, R.map((r) => r.slug)));
  for (const row of existing) {
    const r = R.find((x) => x.slug === row.slug)!;
    if (row.images.length > 0) continue; // мурунтан жаңыланган
    await db.transaction(async (tx) => {
      await tx
        .update(restaurants)
        .set({ images: r.images, description: r.description, cuisine: r.cuisine })
        .where(eq(restaurants.id, row.id));
      await tx.delete(menuItems).where(eq(menuItems.restaurantId, row.id));
      await tx.insert(menuItems).values(menuRows(row.id, r.menu));
    });
  }
}

export async function seed(db: DB) {
  await db.transaction(async (tx) => {
    await tx.insert(users).values({ phone: "+996700000000", name: "Админ", role: "superadmin" }).onConflictDoNothing();
    const [owner] = await tx
      .insert(users)
      .values({ phone: "+996700000001", name: "Жайлоо Ээси" })
      .onConflictDoNothing()
      .returning();

    for (const [i, r] of R.entries()) {
      const { tables, menu, ...data } = r;
      const [row] = await tx
        .insert(restaurants)
        .values({ ...data, phone: `+99631260000${i}`, whatsapp: `+99670060000${i}`, instagram: r.slug.replace("-", "_") })
        .returning();
      await tx.insert(diningTables).values(tables.map(([label, seats, zone]) => ({ restaurantId: row!.id, label, seats, zone })));
      await tx.insert(menuItems).values(menuRows(row!.id, menu));
      if (i === 0 && owner) await tx.insert(restaurantStaff).values({ restaurantId: row!.id, userId: owner.id, role: "owner" });
    }
  });
  console.log("🌱 Демо маалымат кошулду");
}
