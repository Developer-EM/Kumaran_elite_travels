/**
 * A small in-memory stand-in for Supabase (Auth + the PostgREST subset this app uses), so the admin
 * can be tested with fake data and never touch the real (production) project.
 *
 *   MOCK_ENQUIRIES=30 npx tsx tests/mock-supabase/server.ts        # listens on :54329
 *
 * Then start the app pointed at it (see tests/e2e/enquiries-admin.ts, which does both):
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock-publishable
 *   SUPABASE_SECRET_KEY=mock-secret CONTENT_SOURCE=seed ADMIN_EMAILS= next dev -p 3101
 *
 * Admin login: admin@mock.test / mock-password-123.
 * Test helpers (no auth): GET /__mock/tables/<name>, POST /__mock/reset {enquiries: n}, POST /__mock/insert/<name>.
 *
 * MOCK_CONTENT=seed also fills the content tables with the day-one content (src/content/seed-data.ts,
 * as scripts/seed.ts writes it), so the app can run with CONTENT_SOURCE=supabase against the mock
 * and the public pages show what the admin saves. New rows get the column defaults of
 * supabase/migrations, slugs are unique (error 23505), upserts merge on the key, and Storage
 * keeps uploaded files in memory (served at /storage/v1/object/public/<bucket>/<path>).
 *
 * Supported: filters eq, neq, gt, gte, lt, lte, like, in, is (and `col->>key` JSON paths), order,
 * limit/offset, Prefer count=exact (Content-Range), HEAD, single (Accept object), insert, update,
 * delete (Prefer return=representation). RLS is not modelled: the app's own checks are what is tested.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';
import {
  aboutPage,
  announcementBar,
  contactInfo,
  contactPage,
  gallery,
  heroSection,
  homeAbout,
  packages,
  places,
  seoMeta,
  services,
  stats,
  testimonials,
  vehicles,
} from '../../src/content/seed-data';

const PORT = Number(process.env.MOCK_PORT ?? 54329);
export const ADMIN = { id: '00000000-0000-4000-8000-000000000001', email: 'admin@mock.test', password: 'mock-password-123' };

type Row = Record<string, unknown>;
const tables = new Map<string, Row[]>();
/** Storage: "<bucket>/<path>" → file. */
const files = new Map<string, { type: string; body: Buffer }>();
let serial = 1;

const SERVICES = ['Airport Transfer', 'One Way Taxi', 'Round Trip / Outstation', 'Local Sightseeing', 'Temple Tour', 'Tour Package', 'Tourist Bus / Tempo Traveller'];
const NAMES = ['Priya Raman', 'Arjun Kumar', 'Meenakshi Sundaram', 'Rahul Verma', 'Lakshmi Narayanan', 'Karthik Subramaniam', 'Anitha', 'Venkatesh Iyer'];
const PLACES = ['Trichy Airport', 'Srirangam Temple', 'Madurai Meenakshi Temple', 'Thanjavur Big Temple', 'Rameswaram', 'Kodaikanal', 'Chennai Central'];

/** Fake enquiries, newest first by created_at, a mix of popup, booking and contact rows. */
export function fakeEnquiries(n: number): Row[] {
  const rows: Row[] = [];
  const now = Date.now();
  for (let i = 0; i < n; i++) {
    const service = SERVICES[i % SERVICES.length];
    const tour = service === 'Temple Tour' || service === 'Tour Package';
    const source = i % 5 === 1 ? 'booking' : i % 11 === 7 ? 'contact' : 'enquiry';
    const digits = `9${String(866779551 + i * 7919).slice(-9)}`;
    const details: Row = { kind: tour ? 'tour' : 'airport', contact_method: i % 2 ? 'Call' : 'WhatsApp', ip_hash: 'x' };
    if (!tour) {
      details.pickup = PLACES[i % PLACES.length];
      details.drop = i % 3 === 0 ? `${PLACES[(i + 2) % PLACES.length]} via the long scenic road past ${PLACES[(i + 4) % PLACES.length]}` : PLACES[(i + 1) % PLACES.length];
      details.travel_time = '06:30';
    } else {
      details.adults = 2 + (i % 3);
      if (i % 2) details.children = 1;
      details.days = 3;
    }
    rows.push({
      id: randomUUID(),
      created_at: new Date(now - i * 3_600_000 * 5).toISOString(),
      source,
      name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${i}` : ''}`,
      phone: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      email: null,
      service,
      item: tour ? `${PLACES[i % PLACES.length]} ${service}` : null,
      travel_date: new Date(now + (i + 3) * 86_400_000).toISOString().slice(0, 10),
      passengers: tour ? null : 1 + (i % 6),
      message: i % 4 === 0 ? `Please arrange a clean car with AC. We have ${1 + (i % 3)} large suitcases and an elderly parent.\nCall after 6 pm.` : null,
      details,
    });
  }
  return rows;
}

/** Column defaults of supabase/migrations for the content tables (applied to inserted rows). */
const DEFAULTS: Record<string, Row> = {
  services: { summary: '', description: '', image: '', image_alt: '', gallery: [], tag_label: '', categories: [], points: [], primary_cta: null, secondary_cta: null, show_on_services_page: true, sort_order: 0, show_on_home: false, home_title: null, home_summary: null, home_image: null, home_category: null, home_link: null, home_link_label: null, home_sort_order: 0, is_published: true, seo_title: null, seo_description: null, og_image: null },
  packages: { summary: '', description: '', image: '', image_alt: '', gallery: [], category: '', category_label: '', duration_label: '', home_duration_label: null, meta: [], chips: [], inclusions: [], exclusions: [], itinerary: [], price_amount: null, price_text: 'Contact for pricing (Custom)', whatsapp_message: '', enquire_service: 'South India Tour Package', enquire_message: '', show_on_home: true, sort_order: 0, is_published: true, seo_title: null, seo_description: null, og_image: null },
  vehicles: { summary: '', image: '', image_alt: '', image_style: 'cutout', category: '', category_label: '', specs: [], features: [], book_label: '', whatsapp_message: '', secondary_cta: null, seats: null, show_on_home: false, home_name: null, home_seats_label: null, home_image: null, home_sort_order: 0, sort_order: 0, is_published: true },
  places: { tagline: '', kicker: '', summary: '', description: '', image: '', image_alt: '', gallery: [], categories: [], primary_cta: null, secondary_cta: null, is_featured: false, featured_sort_order: 0, sort_order: 0, is_published: true, seo_title: null, seo_description: null, og_image: null },
  gallery_items: { title: '', caption: '', category: 'Destinations', show_in_home_carousel: false, sort_order: 0, is_published: true },
  testimonials: { city: '', avatar: '', rating: 5, sort_order: 0, is_published: true },
};
/** Tables whose slug is unique. */
const UNIQUE_SLUG = new Set(['services', 'packages', 'vehicles', 'places']);
/** Primary key used by upserts. */
const KEY: Record<string, string> = { page_content: 'key', seo_meta: 'page_key', page_hero: 'page_key' };

function seedContent() {
  const withIds = (rows: object[]) => rows.map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...structuredClone(r) }) as Row);
  tables.set('contact_info', [{ id: 1, ...structuredClone(contactInfo) }]);
  tables.set('hero_section', [{ id: 1, media_type: 'image', ...structuredClone(heroSection) }]);
  tables.set('announcement_bar', [{ id: 1, ...structuredClone(announcementBar) }]);
  tables.set('page_content', [
    { key: 'stats', data: structuredClone(stats) },
    { key: 'home_about', data: structuredClone(homeAbout) },
    { key: 'about', data: structuredClone(aboutPage) },
    { key: 'contact', data: structuredClone(contactPage) },
  ]);
  tables.set('seo_meta', structuredClone(seoMeta) as unknown as Row[]);
  tables.set('services', withIds(services));
  tables.set('packages', withIds(packages));
  tables.set('vehicles', withIds(vehicles));
  tables.set('places', withIds(places));
  tables.set('gallery_items', withIds(gallery));
  tables.set('testimonials', withIds(testimonials));
}

export function reset(enquiries = Number(process.env.MOCK_ENQUIRIES ?? 30)) {
  tables.clear();
  files.clear();
  tables.set('admin_users', [{ user_id: ADMIN.id, email: ADMIN.email }]);
  tables.set('enquiries', fakeEnquiries(enquiries));
  tables.set('login_attempts', []);
  if (process.env.MOCK_CONTENT === 'seed') seedContent();
}

const table = (name: string) => {
  if (!tables.has(name)) tables.set(name, []);
  return tables.get(name)!;
};

// ---------------------------------------------------------------------------------------------
// PostgREST subset
// ---------------------------------------------------------------------------------------------
function valueOf(row: Row, col: string): unknown {
  const m = /^(\w+)->>?(\w+)$/.exec(col);
  if (m) {
    const obj = row[m[1]] as Row | null | undefined;
    const v = obj?.[m[2]];
    return v === undefined || v === null ? null : String(v);
  }
  return row[col];
}

function matches(row: Row, col: string, expr: string): boolean {
  const dot = expr.indexOf('.');
  let op = expr.slice(0, dot);
  let arg = expr.slice(dot + 1);
  let negate = false;
  if (op === 'not') {
    negate = true;
    const d2 = arg.indexOf('.');
    op = arg.slice(0, d2);
    arg = arg.slice(d2 + 1);
  }
  const v = valueOf(row, col);
  const s = v === null || v === undefined ? null : String(v);
  let ok: boolean;
  switch (op) {
    case 'eq': ok = s === arg; break;
    case 'neq': ok = s !== arg; break;
    case 'gt': ok = s !== null && s > arg; break;
    case 'gte': ok = s !== null && s >= arg; break;
    case 'lt': ok = s !== null && s < arg; break;
    case 'lte': ok = s !== null && s <= arg; break;
    case 'like': ok = s !== null && new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/%/g, '.*')}$`).test(s); break;
    case 'is': ok = arg === 'null' ? s === null : String(v) === arg; break;
    case 'in': {
      const list = arg.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
      ok = s !== null && list.includes(s);
      break;
    }
    default: throw new Error(`mock: unsupported operator ${op}`);
  }
  return negate ? !ok : ok;
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function filtered(rows: Row[], params: URLSearchParams): Row[] {
  let out = rows;
  for (const [k, v] of params) if (!RESERVED.has(k)) out = out.filter((r) => matches(r, k, v));
  return out;
}

function ordered(rows: Row[], order: string | null): Row[] {
  if (!order) return rows;
  const keys = order.split(',').map((p) => {
    const [col, dir] = p.split('.');
    return { col, desc: dir === 'desc' };
  });
  return [...rows].sort((a, b) => {
    for (const { col, desc } of keys) {
      const x = a[col] as string | number;
      const y = b[col] as string | number;
      if (x === y) continue;
      return (x < y ? -1 : 1) * (desc ? -1 : 1);
    }
    return 0;
  });
}

function project(row: Row, select: string | null): Row {
  if (!select || select === '*') return row;
  const out: Row = {};
  for (const c of select.split(',').map((x) => x.trim())) if (c in row) out[c] = row[c];
  return out;
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

function newRow(name: string, input: Row): Row {
  const row: Row = { ...structuredClone(DEFAULTS[name] ?? {}), ...input };
  if (row.id === undefined) row.id = name === 'login_attempts' ? serial++ : randomUUID();
  if (row.created_at === undefined) row.created_at = new Date().toISOString();
  if (name === 'enquiries' && row.details === undefined) row.details = {};
  return row;
}

async function rest(req: IncomingMessage, res: ServerResponse, url: URL) {
  if (!req.headers.apikey) return send(res, 401, { message: 'No API key found in request' });
  const name = url.pathname.replace('/rest/v1/', '');
  const rows = table(name);
  const params = url.searchParams;
  const prefer = String(req.headers.prefer ?? '');
  const wantsObject = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
  const representation = prefer.includes('return=representation');
  const select = params.get('select');

  if (req.method === 'GET' || req.method === 'HEAD') {
    const all = ordered(filtered(rows, params), params.get('order'));
    const offset = Number(params.get('offset') ?? 0);
    const limit = params.has('limit') ? Number(params.get('limit')) : all.length;
    const page = all.slice(offset, offset + limit).map((r) => project(r, select));
    const headers: Record<string, string> = {};
    if (prefer.includes('count=exact')) headers['Content-Range'] = `${page.length ? `${offset}-${offset + page.length - 1}` : '*'}/${all.length}`;
    if (wantsObject) {
      if (page.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${page.length} rows`, hint: null });
      return send(res, 200, page[0], headers);
    }
    if (req.method === 'HEAD') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...headers });
      return res.end();
    }
    return send(res, 200, page, headers);
  }

  const text = await readBody(req);
  const body = text ? JSON.parse(text) : null;
  let affected: Row[] = [];
  const slugTaken = (slug: unknown, self?: Row) => UNIQUE_SLUG.has(name) && slug !== undefined && rows.some((r) => r !== self && r.slug === slug);
  const duplicate = () => send(res, 409, { code: '23505', message: `duplicate key value violates unique constraint "${name}_slug_key"`, details: null, hint: null });
  if (req.method === 'POST') {
    const input = (Array.isArray(body) ? body : [body]) as Row[];
    if (prefer.includes('resolution=merge-duplicates')) {
      // Upsert: merge into the row with the same key, else insert.
      const key = params.get('on_conflict') ?? KEY[name] ?? 'id';
      for (const r of input) {
        const existing = rows.find((x) => String(x[key]) === String(r[key]));
        if (existing) Object.assign(existing, r);
        else rows.push(newRow(name, r));
        affected.push(existing ?? rows[rows.length - 1]);
      }
    } else {
      if (input.some((r) => slugTaken(r.slug))) return duplicate();
      affected = input.map((r) => newRow(name, r));
      rows.push(...affected);
    }
  } else if (req.method === 'PATCH') {
    affected = filtered(rows, params);
    if (affected.some((r) => slugTaken(body?.slug, r))) return duplicate();
    for (const r of affected) Object.assign(r, body);
  } else if (req.method === 'DELETE') {
    affected = filtered(rows, params);
    const gone = new Set(affected);
    tables.set(name, rows.filter((r) => !gone.has(r)));
  } else return send(res, 405, { message: 'method' });

  const out = affected.map((r) => project(r, select));
  if (!representation) return send(res, req.method === 'POST' ? 201 : 204, undefined);
  if (wantsObject) return out.length === 1 ? send(res, 200, out[0]) : send(res, 406, { code: 'PGRST116', message: 'not one row' });
  return send(res, req.method === 'POST' ? 201 : 200, out);
}

// ---------------------------------------------------------------------------------------------
// Auth subset (HS256 tokens: supabase-js then confirms them with GET /auth/v1/user)
// ---------------------------------------------------------------------------------------------
const AUTH_SECRET = 'mock-jwt-secret';
const sessions = new Map<string, string>(); // refresh token → session id
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

function jwt(sessionId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ sub: ADMIN.id, email: ADMIN.email, role: 'authenticated', aud: 'authenticated', aal: 'aal1', session_id: sessionId, iat: now, exp: now + 3600 });
  const sig = createHmac('sha256', AUTH_SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

function verify(token: string | undefined): { session_id: string } | null {
  const [h, b, s] = (token ?? '').split('.');
  if (!h || !b || !s) return null;
  if (createHmac('sha256', AUTH_SECRET).update(`${h}.${b}`).digest('base64url') !== s) return null;
  const claims = JSON.parse(Buffer.from(b, 'base64url').toString());
  if (claims.exp < Date.now() / 1000 || ![...sessions.values()].includes(claims.session_id)) return null;
  return claims;
}

const user = () => ({ id: ADMIN.id, aud: 'authenticated', role: 'authenticated', email: ADMIN.email, email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, factors: [], created_at: '2026-01-01T00:00:00Z' });

function session(sessionId: string) {
  const refresh = randomUUID();
  sessions.set(refresh, sessionId);
  return { access_token: jwt(sessionId), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refresh, user: user() };
}

async function auth(req: IncomingMessage, res: ServerResponse, url: URL) {
  const path = url.pathname.replace('/auth/v1', '');
  const bearer = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (path === '/token') {
    const body = JSON.parse((await readBody(req)) || '{}');
    if (url.searchParams.get('grant_type') === 'password') {
      if (body.email !== ADMIN.email || body.password !== ADMIN.password) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return send(res, 200, session(randomUUID()));
    }
    const sid = sessions.get(body.refresh_token);
    if (!sid) return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
    sessions.delete(body.refresh_token);
    return send(res, 200, session(sid));
  }
  if (path === '/user') return verify(bearer) ? send(res, 200, user()) : send(res, 403, { code: 403, error_code: 'bad_jwt', msg: 'invalid JWT' });
  if (path === '/logout') {
    const claims = verify(bearer);
    if (claims) for (const [k, v] of sessions) if (v === claims.session_id) sessions.delete(k);
    return send(res, 204, undefined);
  }
  if (path === '/.well-known/jwks.json') return send(res, 200, { keys: [] });
  if (path.startsWith('/factors')) return send(res, 200, { all: [], totp: [], phone: [] });
  return send(res, 404, { msg: `mock: no auth route ${path}` });
}

// ---------------------------------------------------------------------------------------------
// Storage subset: upload (POST/PUT /object/<bucket>/<path>), public download; anything else: []
// ---------------------------------------------------------------------------------------------
async function storage(req: IncomingMessage, res: ServerResponse, url: URL) {
  const path = decodeURIComponent(url.pathname.replace('/storage/v1', ''));
  const pub = /^\/object\/public\/(.+)$/.exec(path);
  if (pub && req.method === 'GET') {
    const f = files.get(pub[1]);
    if (!f) return send(res, 404, { message: 'Object not found' });
    res.writeHead(200, { 'Content-Type': f.type, 'Cache-Control': 'no-store' });
    return res.end(f.body);
  }
  const obj = /^\/object\/(?!list\/|public\/|sign\/)(.+)$/.exec(path);
  if (obj && (req.method === 'POST' || req.method === 'PUT')) {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    files.set(obj[1], { type: String(req.headers['content-type'] ?? 'application/octet-stream'), body: Buffer.concat(chunks) });
    return send(res, 200, { Key: obj[1], Id: randomUUID() });
  }
  return send(res, 200, []);
}

// ---------------------------------------------------------------------------------------------
export function start(port = PORT) {
  reset();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    try {
      if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url);
      if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url);
      if (url.pathname.startsWith('/storage/v1/')) return await storage(req, res, url);
      if (url.pathname.startsWith('/__mock/tables/')) return send(res, 200, table(url.pathname.split('/').pop()!));
      if (url.pathname === '/__mock/reset') {
        const body = JSON.parse((await readBody(req)) || '{}');
        reset(body.enquiries);
        return send(res, 200, { ok: true });
      }
      if (url.pathname.startsWith('/__mock/insert/')) {
        const name = url.pathname.split('/').pop()!;
        const body = JSON.parse(await readBody(req));
        const rows = (Array.isArray(body) ? body : [body]).map((r: Row) => newRow(name, r));
        table(name).push(...rows);
        return send(res, 201, rows);
      }
      send(res, 404, { message: `mock: no route ${url.pathname}` });
    } catch (e) {
      send(res, 500, { message: e instanceof Error ? e.message : String(e) });
    }
  });
  server.listen(port, '127.0.0.1');
  return server;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('mock-supabase/server.ts')) {
  start();
  console.log(`Mock Supabase on http://127.0.0.1:${PORT}`);
}
