/** Explicit Auth-to-application account provisioning for the isolated campus project. */
import { createClient } from '@supabase/supabase-js';
import { PrismaClient, RoleCode, UserStatus, UserType } from '@prisma/client';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const PROJECT_REF = 'tejltiuqwirmykverwgd';
const PROJECT_URL = `https://${PROJECT_REF}.supabase.co`;
const PROVISIONING_MARKER = 'campus-auth-provisioner-v1';
const staff = [
  { email: 'owner@campus.test', role: RoleCode.OWNER_ADMIN, code: 'CAMP-EMP-01' },
  { email: 'accountant@campus.test', role: RoleCode.ACCOUNTANT, code: 'CAMP-EMP-06' },
  { email: 'stock.manager@campus.test', role: RoleCode.STOCK_MANAGER, code: 'CAMP-EMP-03' },
  { email: 'quality.controller@campus.test', role: RoleCode.QUALITY_CONTROLLER, code: 'CAMP-EMP-04' },
  { email: 'service.manager@campus.test', role: RoleCode.SERVICE_MANAGER, code: 'CAMP-EMP-02' },
  { email: 'deliverer@campus.test', role: RoleCode.DELIVERER, code: 'CAMP-EMP-05' },
] as const;
const customer = { email: 'customer@campus.test', role: RoleCode.CUSTOMER } as const;

function assertTargets(): void {
  if (process.env.SUPABASE_URL?.replace(/\/$/, '') !== PROJECT_URL) {
    throw new Error(`Provisioning blocked: SUPABASE_URL must be exactly ${PROJECT_URL}.`);
  }
  for (const key of ['DATABASE_URL', 'DIRECT_URL'] as const) {
    const value = process.env[key];
    if (!value) throw new Error(`Provisioning blocked: ${key} is required.`);
    let target: URL;
    try { target = new URL(value); } catch { throw new Error(`Provisioning blocked: ${key} is not a valid PostgreSQL URL.`); }
    const expectedHost = `db.${PROJECT_REF}.supabase.co`;
    const direct = target.hostname === expectedHost && target.pathname === '/postgres';
    const pooler = target.hostname.endsWith('.pooler.supabase.com') &&
      target.username.split('.')[1] === PROJECT_REF && target.pathname === '/postgres';
    if (!(direct || pooler) || !['postgres:', 'postgresql:'].includes(target.protocol)) {
      throw new Error(`Provisioning blocked: ${key} must target the postgres database for project ${PROJECT_REF}.`);
    }
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Provisioning blocked: SUPABASE_SERVICE_ROLE_KEY is required.');
}

async function readPassword(email: string): Promise<string> {
  if (!stdin.isTTY || !stdin.setRawMode) throw new Error('Password entry requires an interactive terminal.');
  stdout.write(`Password for ${email}: `);
  stdin.setRawMode(true);
  stdin.resume();
  let password = '';
  try {
    for await (const chunk of stdin) {
      const input = String(chunk);
      if (input === '\u0003') throw new Error('Password entry cancelled.');
      if (input === '\r' || input === '\n') break;
      if (input === '\u007f' || input === '\b') password = password.slice(0, -1);
      else password += input;
    }
  } finally {
    stdin.setRawMode(false);
    stdout.write('\n');
  }
  if (password.length < 8) throw new Error('Password must contain at least 8 characters.');
  return password;
}

function administratorVerifiedIds(): Record<string, string> {
  const raw = process.env.CAMPUS_AUTH_VERIFIED_UUIDS;
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed as Record<string, string>;
  } catch { throw new Error('CAMPUS_AUTH_VERIFIED_UUIDS must be a JSON object mapping email addresses to verified Auth UUIDs.'); }
}

async function confirmProductionTarget(): Promise<void> {
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await prompt.question(`Production target ${PROJECT_REF} is configured. Type PROVISION ${PROJECT_REF} to continue: `);
    if (answer !== `PROVISION ${PROJECT_REF}`) throw new Error('Provisioning cancelled; confirmation did not match.');
  } finally {
    prompt.close();
  }
}

async function main(): Promise<void> {
  assertTargets(); // No network or database writes are allowed before target validation.
  await confirmProductionTarget(); // Explicit operator confirmation is required before production writes.
  const prisma = new PrismaClient();
  const supabase = createClient(PROJECT_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const explicitIds = administratorVerifiedIds();
  try {
    const records = new Map<string, { id: string; authUserId: string | null; status: UserStatus; userType: UserType }>();
    for (const person of staff) {
      const row = await prisma.user.findUnique({ where: { email: person.email }, include: { roles: true } });
      if (!row || row.userType !== UserType.STAFF || row.employeeCode !== person.code || row.roles.length !== 1 || row.roles[0].role !== person.role) {
        throw new Error(`Provisioning blocked: ${person.email} must already exist with its original ID, employee code, STAFF type, and exactly the ${person.role} role.`);
      }
      if (row.status !== UserStatus.ACTIVE) throw new Error(`Provisioning blocked: ${person.email} is not active.`);
      records.set(person.email, row);
    }
    let customerRow = await prisma.user.findUnique({ where: { email: customer.email }, include: { roles: true } });
    if (customerRow && (customerRow.userType !== UserType.CUSTOMER || customerRow.roles.length !== 1 || customerRow.roles[0].role !== RoleCode.CUSTOMER)) {
      throw new Error('Provisioning blocked: existing customer@campus.test has an unexpected account type or role.');
    }
    if (customerRow?.status !== undefined && customerRow.status !== UserStatus.ACTIVE) throw new Error('Provisioning blocked: customer@campus.test is not active.');

    const users: Array<{ email: string; role: RoleCode; row: (typeof staff)[number] | typeof customer; dbId?: string; authId?: string | null }> = [
      ...staff.map((person) => ({ email: person.email, role: person.role, row: person, dbId: records.get(person.email)!.id, authId: records.get(person.email)!.authUserId })),
      { email: customer.email, role: customer.role, row: customer, dbId: customerRow?.id, authId: customerRow?.authUserId },
    ];
    for (const account of users) {
      let authId = account.authId;
      if (!authId) {
        let existingAuth: { id: string; email?: string; app_metadata?: Record<string, unknown> } | undefined;
        for (let page = 1; ; page += 1) {
          const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
          if (error) throw new Error(`Could not inspect Supabase Auth identities for ${account.email}.`);
          existingAuth = data.users.find((u) => u.email?.toLowerCase() === account.email);
          if (existingAuth || data.users.length < 1000) break;
        }
        if (existingAuth) {
          const marker = existingAuth.app_metadata?.campus_provisioner;
          const verified = explicitIds[account.email] === existingAuth.id;
          if (marker !== PROVISIONING_MARKER && !verified) {
            throw new Error(`Provisioning blocked: ${account.email} already exists in Auth without the campus provisioning marker. Verify it administratively and rerun with CAMPUS_AUTH_VERIFIED_UUIDS mapping this email to its Auth UUID.`);
          }
          authId = existingAuth.id;
        } else {
          const password = await readPassword(account.email);
          const { data, error } = await supabase.auth.admin.createUser({ email: account.email, password, email_confirm: true,
            app_metadata: { campus_provisioner: PROVISIONING_MARKER } });
          password.replace(/./g, '\0');
          if (error || !data.user) throw new Error(`Could not create the Supabase Auth identity for ${account.email}.`);
          authId = data.user.id;
        }
      }

      if (account.dbId) {
        const owner = await prisma.user.findUnique({ where: { authUserId: authId }, select: { id: true } });
        if (owner && owner.id !== account.dbId) throw new Error(`Provisioning blocked: Auth UUID for ${account.email} is linked to another application account.`);
        await prisma.user.update({ where: { id: account.dbId }, data: { authUserId: authId } });
      } else {
        const conflicting = await prisma.user.findFirst({ where: { OR: [{ authUserId: authId }, { email: account.email }] }, select: { id: true } });
        if (conflicting) throw new Error('Provisioning blocked: customer identity conflicts with an existing application account.');
        customerRow = await prisma.user.create({ data: { authUserId: authId, email: account.email, userType: UserType.CUSTOMER,
          roles: { create: { role: RoleCode.CUSTOMER } } }, include: { roles: true } });
      }
      console.info(`Provisioned ${account.email} (${account.role}).`);
    }
    console.info('Campus Auth provisioning completed. Existing staff database IDs, employee codes, and roles were preserved.');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Campus Auth provisioning failed.');
  process.exitCode = 1;
});
