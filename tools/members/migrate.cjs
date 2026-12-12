/* Trusted local CLI only: moves member roles into members/{uid}. Uses ADC/IAM; never load in browser code.
 *
 *   node tools/members/migrate.cjs --project PROJECT                      show the entries it would create
 *   node tools/members/migrate.cjs --project PROJECT --confirm            create them
 *   node tools/members/migrate.cjs --project PROJECT --cleanup            show the retired documents
 *   node tools/members/migrate.cjs --project PROJECT --cleanup --confirm  delete them
 *
 * Reads the retired config/admins, vipMembers and registeredMembers, finds each email's
 * uid (registeredMembers first, then Firebase Auth) and creates members/{uid} =
 * { email, name, role }. Existing entries are never changed, so it is safe to run again.
 */
'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');

const USAGE = 'Migrate:  node tools/members/migrate.cjs --project PROJECT [--confirm]\n'
    + 'Clean up: node tools/members/migrate.cjs --project PROJECT --cleanup [--confirm]\n'
    + 'Add --json for machine-readable output.';
const BATCH = 500;

function clean(email) { return typeof email === 'string' ? email.trim().toLowerCase() : ''; }
function label(name) { return (typeof name === 'string' && name.trim().slice(0, 160)) || null; }

// admins: config/admins.members { email: { name } }; vips: [{ email, name }];
// registered: [{ uid, email, name }]; accounts: Auth users Map(email → { uid, name });
// members: existing Map(uid → { email, name, role }). Administrators outrank VIPs.
function plan({ admins = {}, vips = [], registered = [], accounts = new Map(), members = new Map() }) {
    const roles = new Map(), labels = new Map();
    for (const vip of vips) {
        const email = clean(vip.email);
        if (email) { roles.set(email, 'vip'); labels.set(email, label(vip.name)); }
    }
    for (const [key, info] of Object.entries(admins)) {
        const email = clean(key);
        if (email) { roles.set(email, 'admin'); labels.set(email, label(info && info.name)); }
    }
    const people = new Map(), signedIn = new Set();
    for (const entry of registered) {
        const email = clean(entry.email);
        if (!entry.uid || !email) continue;
        people.set(entry.uid, { email, name: label(entry.name) || labels.get(email) || null });
        signedIn.add(email);
    }
    const unmatched = [];
    for (const [email, role] of roles) {
        if (signedIn.has(email)) continue;
        const account = accounts.get(email);
        if (account) people.set(account.uid, { email, name: label(account.name) || labels.get(email) || null });
        else unmatched.push({ email, role });
    }
    const create = [], kept = [];
    for (const [uid, person] of people) {
        const role = roles.get(person.email) || 'member', current = members.get(uid);
        if (!current) create.push({ uid, email: person.email, name: person.name, role });
        else if (current.role !== role) kept.push({ uid, email: person.email, role: current.role, oldRole: role });
    }
    const byEmail = (a, b) => a.email.localeCompare(b.email) || (a.uid || '').localeCompare(b.uid || '');
    return { create: create.sort(byEmail), unmatched: unmatched.sort(byEmail), kept: kept.sort(byEmail) };
}

function options(argv) {
    const allowed = ['--project', '--confirm', '--cleanup', '--json', '--help'], flags = ['--confirm', '--cleanup', '--json', '--help'];
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i];
        if (!allowed.includes(key)) throw Error('Unknown option: ' + key);
        out[key.slice(2)] = flags.includes(key) ? true : argv[++i];
    }
    return out;
}

// Firebase Auth knows the uid of role holders who never reached the member directory.
async function lookUp(auth, emails, registered) {
    const known = new Set(registered.map(entry => clean(entry.email)));
    const missing = [...new Set(emails.map(clean))].filter(email => email && !known.has(email));
    const accounts = new Map();
    for (let i = 0; i < missing.length; i += 100) {
        const { users } = await auth.getUsers(missing.slice(i, i + 100).map(email => ({ email })));
        for (const user of users) if (user.email) accounts.set(clean(user.email), { uid: user.uid, name: user.displayName });
    }
    return accounts;
}

async function commit(db, items, write) {
    for (let i = 0; i < items.length; i += BATCH) {
        const batch = db.batch();
        items.slice(i, i + BATCH).forEach(item => write(batch, item));
        await batch.commit();
    }
}

function print(summary) {
    const row = entry => '  ' + entry.role.padEnd(7) + entry.email + (entry.name ? '  ' + entry.name : '') + (entry.uid ? '  (' + entry.uid + ')' : '');
    const lines = ['Project ' + summary.project + ': ' + {
        'dry-run': 'dry run, nothing written', migrated: 'entries created',
        'cleanup-dry-run': 'cleanup dry run, nothing deleted', 'cleaned-up': 'retired documents deleted',
    }[summary.mode]];
    lines.push((summary.mode === 'migrated' ? 'Created ' : 'Create ') + summary.create.length + ' member entries' + (summary.create.length ? ':' : '.'));
    summary.create.forEach(entry => lines.push(row(entry)));
    if (summary.unmatched.length) {
        lines.push('Skip ' + summary.unmatched.length + ' emails that never signed in; grant their role after they sign in:');
        summary.unmatched.forEach(entry => lines.push(row(entry)));
    }
    if (summary.kept.length) {
        lines.push('Keep ' + summary.kept.length + ' existing entries whose role differs from the retired data:');
        summary.kept.forEach(entry => lines.push(row(entry) + '  retired role: ' + entry.oldRole));
    }
    if (summary.retired) {
        lines.push((summary.mode === 'cleaned-up' ? 'Deleted' : 'Delete') + ': ' + Object.entries(summary.retired).map(([name, count]) => name + ' ' + count).join(', '));
    }
    if (summary.mode.endsWith('dry-run')) lines.push('Run again with --confirm to apply.');
    console.log(lines.join('\n'));
}

async function main(argv) {
    const args = options(argv);
    if (args.help) { console.log(USAGE); return; }
    if (typeof args.project !== 'string' || !/^[-a-z0-9]+$/.test(args.project)) throw Error('Specify --project explicitly.');
    const emulator = process.env.FIRESTORE_EMULATOR_HOST;
    if (emulator && (!args.project.startsWith('demo-') || !/^(127\.0\.0\.1|localhost):\d+$/.test(emulator))) {
        throw Error('Emulator runs require a loopback demo- project.');
    }
    let sdk;
    try {
        // firebase-admin is installed with the analytics tools.
        const load = createRequire(path.join(__dirname, '../impressions/analytics/package.json'));
        sdk = { app: load('firebase-admin/app'), firestore: load('firebase-admin/firestore'), auth: load('firebase-admin/auth') };
    } catch (_) {
        throw Error('Install firebase-admin first: npm ci --prefix tools/impressions/analytics');
    }
    if (emulator) process.env.METADATA_SERVER_DETECTION = 'none';
    const app = sdk.app.initializeApp({ projectId: args.project, ...(emulator ? {} : { credential: sdk.app.applicationDefault() }) });
    const db = sdk.firestore.getFirestore(app);
    const show = summary => { if (args.json) console.log(JSON.stringify(summary)); else print(summary); };
    try {
        // Settle every read before reporting a failure, so none is still running at terminate().
        const reads = await Promise.allSettled([
            db.doc('config/admins').get(), db.collection('vipMembers').get(),
            db.collection('registeredMembers').get(), db.collection('members').get(),
        ]);
        const failed = reads.find(read => read.status === 'rejected');
        if (failed) throw failed.reason;
        const [roster, vipDocs, registeredDocs, memberDocs] = reads.map(read => read.value);
        const admins = (roster.exists && roster.get('members')) || {};
        const vips = vipDocs.docs.map(doc => ({ email: doc.id, name: doc.get('name') }));
        const registered = registeredDocs.docs.map(doc => ({ uid: doc.id, email: doc.get('email'), name: doc.get('name') }));
        const members = new Map(memberDocs.docs.map(doc => [doc.id, doc.data()]));
        const accounts = await lookUp(sdk.auth.getAuth(app), [...Object.keys(admins), ...vips.map(vip => vip.email)], registered);
        const result = plan({ admins, vips, registered, accounts, members });
        const confirm = args.confirm === true, cleanup = args.cleanup === true;
        const summary = { project: args.project, mode: cleanup ? (confirm ? 'cleaned-up' : 'cleanup-dry-run') : (confirm ? 'migrated' : 'dry-run'), ...result };
        if (cleanup) {
            summary.retired = { 'config/admins': roster.exists ? 1 : 0, vipMembers: vipDocs.size, registeredMembers: registeredDocs.size };
            if (result.create.length) {
                summary.mode = 'cleanup-dry-run';
                show(summary);
                throw Error(result.create.length + ' member entries are not migrated yet; run without --cleanup first.');
            }
            if (confirm) {
                const refs = [...(roster.exists ? [roster.ref] : []), ...vipDocs.docs.map(doc => doc.ref), ...registeredDocs.docs.map(doc => doc.ref)];
                await commit(db, refs, (batch, ref) => batch.delete(ref));
            }
        } else if (confirm) {
            await commit(db, result.create, (batch, entry) => batch.create(db.collection('members').doc(entry.uid),
                { email: entry.email, name: entry.name, role: entry.role }));
        }
        show(summary);
    } finally {
        await db.terminate();
    }
}

main(process.argv.slice(2)).catch(error => { console.error('Members migration: ' + error.message); process.exitCode = 1; });
