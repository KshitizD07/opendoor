import app from '../src/app.js';
import http from 'node:http';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { hashPassword } from '../src/utils/password.js';
import { generateAccessToken } from '../src/utils/token.js';

async function testNotificationsPreferences() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`\n🧪 Testing Notification Preferences APIs on ${baseUrl}...\n`);

  try {
    // Seed test user
    const passwordHash = await hashPassword('StudentPassword123!');
    const user = await authRepository.createUser({
      universityId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      rollNumber: '2026CS902',
      email: 'notif.pref@univ.edu',
      passwordHash,
      fullName: 'Notif Tester',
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

    // Test 1: GET /api/v1/notifications/preferences without token (401)
    console.log('1. Testing GET /api/v1/notifications/preferences without token...');
    const res1 = await fetch(`${baseUrl}/api/v1/notifications/preferences`);
    const data1 = await res1.json();
    console.log(`   Status: ${res1.status} (Expected: 401)`);
    if (res1.status !== 401 || data1.success !== false) {
      throw new Error('Test 1 Failed: Expected 401 Unauthorized');
    }

    // Test 2: GET /api/v1/notifications/preferences with valid token (defaults)
    console.log('\n2. Testing GET /api/v1/notifications/preferences with valid token...');
    const res2 = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      headers: {
        Authorization: `Bearer ${validToken}`,
      },
    });
    const data2 = await res2.json();
    console.log(`   Status: ${res2.status} (Expected: 200)`);
    console.log(`   Default channel: ${data2.data?.preferences?.channel}`);
    console.log(`   Gatepass updates: ${data2.data?.preferences?.gatepassUpdates}`);
    if (
      res2.status !== 200 ||
      data2.success !== true ||
      data2.data?.preferences?.channel !== 'both' ||
      data2.data?.preferences?.gatepassUpdates !== true
    ) {
      throw new Error('Test 2 Failed: Expected default notification preferences');
    }

    // Test 3: PUT /api/v1/notifications/preferences with invalid channel enum
    console.log('\n3. Testing PUT /api/v1/notifications/preferences with invalid channel...');
    const res3 = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify({
        channel: 'carrier_pigeon',
      }),
    });
    const data3 = await res3.json();
    console.log(`   Status: ${res3.status} (Expected: 400)`);
    if (res3.status !== 400 || data3.success !== false) {
      throw new Error('Test 3 Failed: Expected 400 Bad Request on invalid channel');
    }

    // Test 4: PUT /api/v1/notifications/preferences with valid settings
    console.log('\n4. Testing PUT /api/v1/notifications/preferences with valid payload...');
    const updatePayload = {
      emailNotifications: false,
      pushNotifications: true,
      gatepassUpdates: true,
      dueAlerts: false,
      emergencyAlerts: true,
      announcements: false,
      channel: 'push',
    };
    const res4 = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify(updatePayload),
    });
    const data4 = await res4.json();
    console.log(`   Status: ${res4.status} (Expected: 200)`);
    console.log(`   Updated channel: ${data4.data?.preferences?.channel}`);
    console.log(`   Updated emailNotifications: ${data4.data?.preferences?.emailNotifications}`);
    console.log(`   Updated dueAlerts: ${data4.data?.preferences?.dueAlerts}`);
    if (
      res4.status !== 200 ||
      data4.data?.preferences?.channel !== 'push' ||
      data4.data?.preferences?.emailNotifications !== false ||
      data4.data?.preferences?.dueAlerts !== false
    ) {
      throw new Error('Test 4 Failed: Expected 200 with updated notification preferences');
    }

    // Test 5: Fetch again to confirm persistence
    console.log('\n5. Confirming updated preferences via GET...');
    const res5 = await fetch(`${baseUrl}/api/v1/notifications/preferences`, {
      headers: {
        Authorization: `Bearer ${validToken}`,
      },
    });
    const data5 = await res5.json();
    console.log(`   Status: ${res5.status} (Expected: 200)`);
    console.log(`   Persistent channel: ${data5.data?.preferences?.channel}`);
    if (
      res5.status !== 200 ||
      data5.data?.preferences?.channel !== 'push' ||
      data5.data?.preferences?.emailNotifications !== false
    ) {
      throw new Error('Test 5 Failed: Preferences did not persist across requests');
    }

    console.log('\n✅ All Notification Preferences API tests passed successfully!\n');
  } finally {
    server.close();
  }
}

testNotificationsPreferences().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
