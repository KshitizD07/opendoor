import app from '../src/app.js';
import http from 'node:http';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { hashPassword } from '../src/utils/password.js';
import { generateAccessToken } from '../src/utils/token.js';

async function testUsersProfile() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`\n🧪 Testing User Profile APIs on ${baseUrl}...\n`);

  try {
    // 1. Seed test user
    const passwordHash = await hashPassword('StudentPassword123!');
    const user = await authRepository.createUser({
      universityId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      rollNumber: '2026CS901',
      email: 'profile.test@univ.edu',
      passwordHash,
      fullName: 'Alex Profile',
      phone: '+919876543210',
      gender: 'male',
      role: 'student',
      status: 'pending_verification',
    });

    const validToken = generateAccessToken({
      sub: user.id,
      role: user.role,
      status: user.status,
      hostelIds: [],
      tokenVersion: user.tokenVersion || 1,
    });

    // Test 1: GET /api/v1/users/profile - Unauthorized without token
    console.log('1. Testing GET /api/v1/users/profile without token...');
    const res1 = await fetch(`${baseUrl}/api/v1/users/profile`);
    const data1 = await res1.json();
    console.log(`   Status: ${res1.status} (Expected: 401)`);
    if (res1.status !== 401 || data1.success !== false) {
      throw new Error('Test 1 Failed: Expected 401 Unauthorized');
    }

    // Test 2: GET /api/v1/users/profile - Success with valid token
    console.log('\n2. Testing GET /api/v1/users/profile with valid token...');
    const res2 = await fetch(`${baseUrl}/api/v1/users/profile`, {
      headers: {
        Authorization: `Bearer ${validToken}`,
      },
    });
    const data2 = await res2.json();
    console.log(`   Status: ${res2.status} (Expected: 200)`);
    console.log(`   User Email: ${data2.data?.user?.email}`);
    console.log(`   Password hash excluded?: ${data2.data?.user?.passwordHash === undefined}`);
    if (
      res2.status !== 200 ||
      data2.success !== true ||
      data2.data?.user?.email !== user.email ||
      data2.data?.user?.passwordHash !== undefined
    ) {
      throw new Error('Test 2 Failed: Profile retrieval failed or exposed sensitive fields');
    }

    // Test 3: PUT /api/v1/users/profile - Validation error on invalid phone format
    console.log('\n3. Testing PUT /api/v1/users/profile with invalid phone...');
    const res3 = await fetch(`${baseUrl}/api/v1/users/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify({
        phone: 'invalid-phone-string',
      }),
    });
    const data3 = await res3.json();
    console.log(`   Status: ${res3.status} (Expected: 400)`);
    if (res3.status !== 400 || data3.success !== false) {
      throw new Error('Test 3 Failed: Expected 400 Bad Request on invalid phone');
    }

    // Test 4: PUT /api/v1/users/profile - Successful profile update
    console.log('\n4. Testing PUT /api/v1/users/profile with valid updates...');
    const updatePayload = {
      fullName: 'Alex Profile Updated',
      phone: '+919999888877',
      gender: 'other',
    };
    const res4 = await fetch(`${baseUrl}/api/v1/users/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify(updatePayload),
    });
    const data4 = await res4.json();
    console.log(`   Status: ${res4.status} (Expected: 200)`);
    console.log(`   Updated Name: ${data4.data?.user?.fullName}`);
    console.log(`   Updated Phone: ${data4.data?.user?.phone}`);
    console.log(`   Updated Gender: ${data4.data?.user?.gender}`);
    if (
      res4.status !== 200 ||
      data4.data?.user?.fullName !== updatePayload.fullName ||
      data4.data?.user?.phone !== updatePayload.phone ||
      data4.data?.user?.gender !== updatePayload.gender
    ) {
      throw new Error('Test 4 Failed: Expected 200 with updated fields');
    }

    // Test 5: Verify updates cannot tamper with immutable fields (e.g. role, email, status)
    console.log('\n5. Testing PUT /api/v1/users/profile tamper resistance...');
    const res5 = await fetch(`${baseUrl}/api/v1/users/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify({
        role: 'super_admin',
        status: 'active',
        email: 'hacked@univ.edu',
      }),
    });
    const data5 = await res5.json();
    console.log(`   Status: ${res5.status} (Expected: 200)`);
    console.log(`   Role remaining unchanged: ${data5.data?.user?.role === 'student'}`);
    console.log(`   Email remaining unchanged: ${data5.data?.user?.email === user.email}`);
    if (
      res5.status !== 200 ||
      data5.data?.user?.role !== 'student' ||
      data5.data?.user?.email !== user.email
    ) {
      throw new Error('Test 5 Failed: Protected fields were altered!');
    }

    console.log('\n✅ All User Profile API tests passed successfully!\n');
  } finally {
    server.close();
  }
}

testUsersProfile().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
