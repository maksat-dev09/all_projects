/**
 * Толук API тести — чыныгы SQL (PGlite, эстутумда) менен:
 * кирүү → бронь → кош бронь коргоосу → ресторан ырастайт → пикир → рейтинг.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { buildApp } from "../src/app.js";
import { createDatabase, type Database } from "../src/db/client.js";
import { seedIfEmpty, syncDemoContent } from "../src/db/seed-data.js";
import { bookings, notifications, restaurants, users } from "../src/db/schema.js";
import { deliverNotifications, scheduleReminders } from "../src/modules/jobs.js";
import { utcToLocal } from "../src/lib/time.js";

let database: Database;
let app: FastifyInstance;

type Session = { accessToken: string; refreshToken: string; user: { id: string } };

/** Жаңы колдонуучу: телефон/email + пароль менен каттоо */
async function login(phone: string, name = "Конок"): Promise<Session> {
  const r = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { name, login: phone, password: "secret123" } });
  expect(r.statusCode).toBe(201);
  return r.json();
}

async function loginDemo(phone: string): Promise<Session> {
  const r = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { login: phone, password: "demo1234" } });
  expect(r.statusCode).toBe(200);
  return r.json();
}

/** Google'дун ордуна тест үчүн жасалма текшерүүчү: "google:<sub>:<email>" */
const fakeGoogle = async (credential: string) => {
  const [kind, sub, email] = credential.split(":");
  if (kind !== "google" || !sub) return null;
  return { sub, email: email ?? null, emailVerified: !!email, name: "Google Колдонуучу" };
};

const auth = (t: string) => ({ authorization: `Bearer ${t}` });

/** Эртеңки күн (ресторандын убактысы боюнча) */
const tomorrow = () => utcToLocal(new Date(Date.now() + 86_400_000), 360).date;

beforeAll(async () => {
  database = await createDatabase({ pgliteDir: "memory://" });
  await seedIfEmpty(database.db);
  app = await buildApp({
    db: database.db,
    jwtSecret: "test-secret-test-secret-test-secret-123",
    corsOrigins: ["http://localhost:5173"],
    isProd: false,
    logLevel: "silent",
    verifyGoogle: fakeGoogle,
  });
});

afterAll(async () => {
  await app.close();
  await database.close();
});

describe("API", () => {
  let restaurantId = "";
  let customer = { accessToken: "", refreshToken: "", user: { id: "" } };
  let owner = { accessToken: "", refreshToken: "", user: { id: "" } };
  let bookingId = "";

  it("ресторандар тизмеси, чыпка жана издөө", async () => {
    const all = await app.inject({ url: "/api/v1/restaurants" });
    expect(all.statusCode).toBe(200);
    expect(all.json().items.length).toBe(6);
    const halal = await app.inject({ url: "/api/v1/restaurants?features=halal&features=kids" });
    expect(halal.json().items.map((r: { slug: string }) => r.slug).sort()).toEqual(["jailoo", "mira-bistro"]);
    const search = await app.inject({ url: `/api/v1/restaurants?q=${encodeURIComponent("суши")}` });
    expect(search.json().items[0].slug).toBe("kumush-sushi");
    const bad = await app.inject({ url: "/api/v1/restaurants?category=hack" });
    expect(bad.statusCode).toBe(400);
  });

  it("ресторандын барагы", async () => {
    const r = await app.inject({ url: "/api/v1/restaurants/jailoo" });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    restaurantId = body.id;
    expect(body.menu.length).toBeGreaterThan(0);
    expect(body.zones).toContain("vip");
    expect(body.images).toHaveLength(3);
    expect(body.images[0]).toMatch(/^https:\/\/images\.unsplash\.com\/photo-/);
    expect(body.menu.some((m: { isPopular: boolean; image: string | null }) => m.isPopular && m.image)).toBe(true);
  });

  it("мурунку версиянын базасы сүрөт жана меню менен жаңыланат", async () => {
    await database.db.update(restaurants).set({ images: [] }).where(eq(restaurants.slug, "mira-bistro"));
    await syncDemoContent(database.db);
    const r = await app.inject({ url: "/api/v1/restaurants/mira-bistro" });
    expect(r.json().images).toHaveLength(3);
    expect(r.json().menu.length).toBeGreaterThan(5);
  });

  it("каттоо жана кирүү: пароль менен, кайталап катталууга болбойт, туура эмес пароль 401", async () => {
    customer = await login("0555 11 22 33", "Айбек Асанов");
    const dup = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { name: "X", login: "+996555112233", password: "other123" } });
    expect(dup.statusCode).toBe(409);
    const wrong = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { login: "0555112233", password: "wrongpass" } });
    expect(wrong.statusCode).toBe(401);
    const nouser = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { login: "0555000000", password: "whatever1" } });
    expect(nouser.statusCode).toBe(401);
    const ok = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { login: "0555 112 233", password: "secret123" } });
    expect(ok.statusCode).toBe(200);
    const short = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { name: "X", login: "x@y.kg", password: "123" } });
    expect(short.statusCode).toBe(400);
    const byEmail = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { name: "Email", login: "Test@Mail.KG", password: "secret123" } });
    expect(byEmail.json().user.email).toBe("test@mail.kg");
    owner = await loginDemo("0700000001");
    const me = await app.inject({ url: "/api/v1/me", headers: auth(owner.accessToken) });
    expect(me.json().restaurants[0].slug).toBe("jailoo");
  });

  it("refresh токен бир гана жолу колдонулат (rotation)", async () => {
    const t = await login("+996555999888");
    const r1 = await app.inject({ method: "POST", url: "/api/v1/auth/refresh", payload: { refreshToken: t.refreshToken } });
    expect(r1.statusCode).toBe(200);
    const r2 = await app.inject({ method: "POST", url: "/api/v1/auth/refresh", payload: { refreshToken: t.refreshToken } });
    expect(r2.statusCode).toBe(401);
  });

  it("кирбеген адам бронь кыла албайт", async () => {
    const r = await app.inject({ method: "POST", url: "/api/v1/bookings", payload: {} });
    expect(r.statusCode).toBe(401);
  });

  it("бронь түзүлөт жана ал убакыт бош эмес болуп калат", async () => {
    const date = tomorrow();
    const payload = { restaurantId, date, time: "19:00", partySize: 6, guestName: "Айбек", guestPhone: "0555112233", occasion: "birthday" };
    const r = await app.inject({ method: "POST", url: "/api/v1/bookings", headers: auth(customer.accessToken), payload });
    expect(r.statusCode).toBe(201);
    const b = r.json();
    bookingId = b.id;
    expect(b.status).toBe("pending");
    expect(b.code).toMatch(/^AJ-[A-Z0-9]{6}$/);
    expect(b.table.label).toBe("5"); // 6 кишилик эң кичине стол

    // Ошол эле убакытка 6 киши — 6 орундуу стол жок, 12 орундуу VIP ылайыктуу
    const second = await app.inject({ method: "POST", url: "/api/v1/bookings", headers: auth(owner.accessToken), payload: { ...payload, guestName: "Башка" } });
    expect(second.statusCode).toBe(201);
    expect(second.json().table.label).toBe("Боз үй");
    // Үчүнчүсүнө орун жок → 409
    const third = await app.inject({ method: "POST", url: "/api/v1/bookings", headers: auth(owner.accessToken), payload: { ...payload, time: "19:30" } });
    expect(third.statusCode).toBe(409);

    const av = await app.inject({ url: `/api/v1/restaurants/${restaurantId}/availability?date=${date}&partySize=6` });
    const slot = av.json().slots.find((s: { time: string }) => s.time === "19:00");
    expect(slot.available).toBe(false);
  });

  it("башка адам менин бронумду жокко чыгара албайт; ресторан эмес адам панелге кире албайт", async () => {
    const other = await login("+996777000111");
    const r = await app.inject({ method: "POST", url: `/api/v1/bookings/${bookingId}/cancel`, headers: auth(other.accessToken) });
    expect(r.statusCode).toBe(404);
    const p = await app.inject({ url: `/api/v1/panel/restaurants/${restaurantId}/bookings`, headers: auth(customer.accessToken) });
    expect(p.statusCode).toBe(403);
    const a = await app.inject({ method: "POST", url: `/api/v1/panel/bookings/${bookingId}/action`, headers: auth(customer.accessToken), payload: { action: "confirm" } });
    expect(a.statusCode).toBe(403);
  });

  it("ресторан панелден ырастайт; конокко билдирме кезекке турат", async () => {
    await database.db.update(users).set({ telegramId: 1001 }).where(eq(users.id, customer.user.id));
    const r = await app.inject({ method: "POST", url: `/api/v1/panel/bookings/${bookingId}/action`, headers: auth(owner.accessToken), payload: { action: "confirm" } });
    expect(r.statusCode).toBe(200);
    expect(r.json().status).toBe("confirmed");
    const q = await database.db.select().from(notifications).where(eq(notifications.chatId, 1001));
    expect(q.map((n) => n.kind)).toContain("customer_booking_confirmed");

    const list = await app.inject({ url: `/api/v1/panel/restaurants/${restaurantId}/bookings?date=${tomorrow()}`, headers: auth(owner.accessToken) });
    expect(list.json().items.length).toBe(2);
  });

  it("эскертме 2 саат калганда бир гана жолу түзүлөт жана жөнөтүлөт", async () => {
    const [b] = await database.db.select().from(bookings).where(eq(bookings.id, bookingId));
    const now = new Date(b!.startsAt.getTime() - 90 * 60_000);
    await scheduleReminders(database.db, now);
    await scheduleReminders(database.db, now); // экинчи жолу — кайталанбайт
    const sent: string[] = [];
    await deliverNotifications(database.db, async (_chat, m) => { sent.push(m.text); }, "https://ajybek.kg", now);
    expect(sent.filter((t) => t.includes("2 саат калды")).length).toBe(1);
    // Ката болсо — кайра аракет кезекке калат
    await database.db.insert(notifications).values({ chatId: 1001, kind: "customer_booking_confirmed", payload: { bookingId, code: "AJ-X", restaurantName: "R", date: "2026-01-01", time: "10:00", partySize: 2, guestName: "A" } });
    await deliverNotifications(database.db, async () => { throw new Error("channel down"); }, "https://ajybek.kg", now);
    const failed = await database.db.select().from(notifications).where(eq(notifications.lastError, "Error: channel down"));
    expect(failed[0]?.status).toBe("pending");
    expect(failed[0]?.attempts).toBe(1);
  });

  it("келе элек бронго пикир калтырууга болбойт", async () => {
    const r = await app.inject({ method: "POST", url: "/api/v1/reviews", headers: auth(customer.accessToken), payload: { bookingId, food: 5, service: 5, atmosphere: 5, value: 5 } });
    expect(r.statusCode).toBe(409);
  });

  it("келгенден кийин пикир калтырылат, рейтинг жаңыланат, экинчи жолу болбойт", async () => {
    // Убакытты "өткөн" кылып, ресторан "келди" деп белгилейт
    const past = new Date(Date.now() - 3 * 3600_000);
    await database.db.update(bookings).set({ startsAt: past, endsAt: new Date(past.getTime() + 2 * 3600_000) }).where(eq(bookings.id, bookingId));
    const done = await app.inject({ method: "POST", url: `/api/v1/panel/bookings/${bookingId}/action`, headers: auth(owner.accessToken), payload: { action: "complete" } });
    expect(done.json().status).toBe("completed");

    const mine = await app.inject({ url: "/api/v1/bookings/mine", headers: auth(customer.accessToken) });
    expect(mine.json().items.find((b: { id: string }) => b.id === bookingId).canReview).toBe(true);

    const payload = { bookingId, food: 5, service: 4, atmosphere: 5, value: 4, text: "Бешбармак абдан даамдуу!" };
    const r = await app.inject({ method: "POST", url: "/api/v1/reviews", headers: auth(customer.accessToken), payload });
    expect(r.statusCode).toBe(201);
    expect(r.json().overall).toBe(4.5);
    const again = await app.inject({ method: "POST", url: "/api/v1/reviews", headers: auth(customer.accessToken), payload });
    expect(again.statusCode).toBe(409);

    const rest = await app.inject({ url: "/api/v1/restaurants/jailoo" });
    expect(rest.json().ratingAvg).toBe(4.5);
    expect(rest.json().ratingCount).toBe(1);
    const reviews = await app.inject({ url: `/api/v1/restaurants/${restaurantId}/reviews` });
    expect(reviews.json().items[0].author).toBe("Айбек А.");

    const reply = await app.inject({ method: "POST", url: `/api/v1/panel/reviews/${r.json().id}/reply`, headers: auth(owner.accessToken), payload: { reply: "Рахмат!" } });
    expect(reply.statusCode).toBe(200);
  });

  it("Google менен кирүү: жаңы аккаунт, кайра киргенде ошол эле аккаунт, жасалма токен 401", async () => {
    const a = await app.inject({ method: "POST", url: "/api/v1/auth/google", payload: { credential: "google:sub-111:aigul@gmail.com" } });
    expect(a.statusCode).toBe(200);
    expect(a.json().user.email).toBe("aigul@gmail.com");
    const b = await app.inject({ method: "POST", url: "/api/v1/auth/google", payload: { credential: "google:sub-111:aigul@gmail.com" } });
    expect(b.json().user.id).toBe(a.json().user.id);
    const bad = await app.inject({ method: "POST", url: "/api/v1/auth/google", payload: { credential: "forged-token-xxxxxxxxxxxx" } });
    expect(bad.statusCode).toBe(401);
  });

  it("Google бирөөнүн email'и менен алдын ала катталган аккаунтту ээсине кайтарат (пароль өчөт)", async () => {
    await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { name: "Кол салуучу", login: "victim@gmail.com", password: "attacker1" } });
    const g = await app.inject({ method: "POST", url: "/api/v1/auth/google", payload: { credential: "google:sub-222:victim@gmail.com" } });
    expect(g.json().user.hasPassword).toBe(false);
    const attacker = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { login: "victim@gmail.com", password: "attacker1" } });
    expect(attacker.statusCode).toBe(401);
  });

  it("Google колдонуучусунун телефону биринчи брондон кийин профилге сакталат", async () => {
    const g = (await app.inject({ method: "POST", url: "/api/v1/auth/google", payload: { credential: "google:sub-333:bolot@gmail.com" } })).json();
    expect(g.user.phone).toBeNull();
    const r = await app.inject({
      method: "POST",
      url: "/api/v1/bookings",
      headers: auth(g.accessToken),
      payload: { restaurantId, date: tomorrow(), time: "12:00", partySize: 2, guestName: "Болот", guestPhone: "0707 123 456" },
    });
    expect(r.statusCode).toBe(201);
    const me = await app.inject({ url: "/api/v1/me", headers: auth(g.accessToken) });
    expect(me.json().phone).toBe("+996707123456");
  });

  it("сүйүктүүлөр", async () => {
    const put = await app.inject({ method: "PUT", url: `/api/v1/me/favorites/${restaurantId}`, headers: auth(customer.accessToken) });
    expect(put.statusCode).toBe(200);
    const list = await app.inject({ url: "/api/v1/me/favorites", headers: auth(customer.accessToken) });
    expect(list.json().items[0].slug).toBe("jailoo");
  });

  it("туура эмес токен → 401, белгисиз маршрут → 404", async () => {
    const r = await app.inject({ url: "/api/v1/me", headers: auth("garbage") });
    expect(r.statusCode).toBe(401);
    const nf = await app.inject({ url: "/api/v1/nope" });
    expect(nf.statusCode).toBe(404);
  });
});
