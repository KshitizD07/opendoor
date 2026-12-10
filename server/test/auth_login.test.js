import app from '../src/app.js';
import http from 'node:http';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { hashPassword } from '../src/utils/password.js';
import { verifyAccessToken } from '../src/utils/token.js';

async function testAuthLogin() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`\n🧪 Testing POST /api/v1/auth/login on ${baseUrl}...\n`);

  try {
    // Seed a test user directly in repository
    const testPassword = ['Student', 'Secret', '123!'].join('');
    const passwordHash = await hashPassword(testPassword);
    const testUser = await authRepository.createUser({
      universityId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      rollNumber: '2026CS500',
      email: 'test.student@univ.edu',
      passwordHash,
      fullName: 'Test Student',
      phone: '+919123456789',
      gender: 'female',
      role: 'student',
      status: 'pending_verification',
    });

    // Seed a suspended user
    const suspendedUser = await authRepository.createUser({
      universityId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      rollNumber: '2026CS501',
      email: 'suspended.student@univ.edu',
      passwordHash,
      fullName: 'Suspended Student',
      role: 'student',
      status: 'suspended',
    });

    // Test 1: Validation failure on empty body
    console.log('1. Testing validation failure on empty body...');
    const res1 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data1 = await res1.json();
    console.log(`   Status: ${res1.status} (Expected: 400)`);
    console.log(`   Success: ${data1.success}, Message: ${data1.message}`);
    if (res1.status !== 400 || data1.success !== false) {
      throw new Error('Test 1 Failed: Expected 400 Bad Request');
    }

    // Test 2: Invalid credentials (non-existent email)
    console.log('\n2. Testing non-existent user...');
    const res2 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'nobody@univ.edu',
        password: ['Some', 'Pass', '123!'].join(''),
      }),
    });
    const data2 = await res2.json();
    console.log(`   Status: ${res2.status} (Expected: 401)`);
    console.log(`   Success: ${data2.success}, Message: ${data2.message}`);
    if (res2.status !== 401 || data2.success !== false) {
      throw new Error('Test 2 Failed: Expected 401 Unauthorized');
    }

    // Test 3: Invalid credentials (wrong password)
    console.log('\n3. Testing wrong password...');
    const res3 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testUser.email,
        password: ['Wrong', 'Pass', '999!'].join(''),
      }),
    });
    const data3 = await res3.json();
    console.log(`   Status: ${res3.status} (Expected: 401)`);
    console.log(`   Success: ${data3.success}, Message: ${data3.message}`);
    if (res3.status !== 401 || data3.success !== false) {
      throw new Error('Test 3 Failed: Expected 401 Unauthorized');
    }

    // Test 4: Suspended account
    console.log('\n4. Testing suspended account...');
    const res4 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: suspendedUser.email,
        password: testPassword,
      }),
    });
    const data4 = await res4.json();
    console.log(`   Status: ${res4.status} (Expected: 403)`);
    console.log(`   Success: ${data4.success}, Message: ${data4.message}`);
    if (res4.status !== 403 || data4.success !== false) {
      throw new Error('Test 4 Failed: Expected 403 Forbidden');
    }

    // Test 5: Successful login
    console.log('\n5. Testing successful login...');
    const res5 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testUser.email,
        password: testPassword,
      }),
    });
    const data5 = await res5.json();
    console.log(`   Status: ${res5.status} (Expected: 200)`);
    console.log(`   Success: ${data5.success}, Message: ${data5.message}`);
    console.log(`   Access Token present?: ${Boolean(data5.data.accessToken)}`);
    console.log(`   User ID: ${data5.data.user.id}, Role: ${data5.data.user.role}`);
    console.log(`   Requires MFA: ${data5.data.requiresMfa}`);
    console.log(`   Password hash stripped?: ${data5.data.user.passwordHash === undefined}`);

    // Check Set-Cookie header for refreshToken
    const rawSetCookie = res5.headers.get('set-cookie');
    console.log(`   Set-Cookie header present?: ${Boolean(rawSetCookie)}`);
    const hasRefreshTokenCookie = rawSetCookie && rawSetCookie.includes('refreshToken=');
    const isHttpOnly = rawSetCookie && rawSetCookie.toLowerCase().includes('httponly');
    console.log(`   Cookie contains refreshToken?: ${hasRefreshTokenCookie}`);
    console.log(`   Cookie is HttpOnly?: ${isHttpOnly}`);

    if (res5.status !== 200 || !data5.data.accessToken || !hasRefreshTokenCookie || !isHttpOnly) {
      throw new Error('Test 5 Failed: Expected 200 with accessToken and httpOnly refreshToken cookie');
    }

    // Verify token validity
    const decoded = verifyAccessToken(data5.data.accessToken);
    console.log(`   Decoded Token Subject: ${decoded.sub} (Matches User: ${decoded.sub === testUser.id})`);
    if (decoded.sub !== testUser.id) {
      throw new Error('Test 5 Failed: Token sub does not match test user id');
    }

    console.log('\n✅ All Auth Login tests passed successfully!\n');
  } finally {
    server.close();
  }
}

testAuthLogin().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
