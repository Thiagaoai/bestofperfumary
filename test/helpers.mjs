import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function start(t, preview, stripeMode = 'off') {
  const directory=await mkdtemp(join(tmpdir(),'bop-test-'));
  const database=join(directory,'orders.sqlite');
  const storeFile=join(directory,'store.sqlite');
  const uploadDir=join(directory,'uploads');
  const child=spawn(process.execPath,['--disable-warning=ExperimentalWarning','server.mjs'],{
    env:{...process.env,PORT:'0',BOP_PREVIEW:preview?'1':'0',BOP_PREVIEW_HOST:'preview.example.test',BOP_DB_FILE:database,
      BOP_STORE_DB_FILE:storeFile,BOP_UPLOAD_DIR:uploadDir,
      BOP_STRIPE_MODE:stripeMode,BOP_STRIPE_KEY:'sk_test_fixture',BOP_STRIPE_WEBHOOK_SECRET:'whsec_fixture',
      BOP_STRIPE_DB_FILE:join(directory,'stripe-test.sqlite') },
    stdio:['ignore','pipe','inherit'],
  });
  const exited=once(child,'exit');
  t.after(async()=>{
    child.kill();
    await exited;
    await rm(directory,{recursive:true,force:true});
  });
  const [started]=await Promise.race([
    once(child.stdout,'data'),
    exited.then(()=>{throw Error('Store server exited before startup.');}),
  ]);
  const origin=started.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(origin);
  const get=(route, options)=>fetch(origin+route,options);
  return {get,origin,database,storeFile,uploadDir};
}

export async function createAdminUser(storeFile, email, password) {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/admin-user.mjs', email], {
    env: { ...process.env, BOP_STORE_DB_FILE: storeFile },
    stdio: ['pipe', 'ignore', 'ignore'],
  });
  const exited = once(child, 'exit');
  child.stdin.on('error', error => {
    if (error.code !== 'EPIPE') child.emit('error', error);
  });
  child.stdin.end(password + '\n');
  const [code] = await exited;
  return code;
}

export async function loginAsAdmin(get, origin, storeFile) {
  const email = 'dono@example.com';
  const password = 'uma senha longa o bastante';
  assert.equal(await createAdminUser(storeFile, email, password), 0);
  const response = await get('/admin/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}
