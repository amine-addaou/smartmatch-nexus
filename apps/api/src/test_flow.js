async function testFlow() {
  // 1. Login
  const loginRes = await fetch('http://localhost:4000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'am.123.321aaa@gmail.com',
      password: '123456789a@A'
    })
  });
  const cookieHeader = loginRes.headers.get('set-cookie');

  // 2. PATCH profile with personal data (firstName, lastName, phone, city, etc.)
  const patchRes = await fetch('http://localhost:3000/api/v1/candidates/me/profile', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieHeader || ''
    },
    body: JSON.stringify({
      firstName: 'Amine',
      lastName: 'Addaou',
      phoneNumber: '+33612345678',
      currentCity: 'Paris',
      currentCountry: 'France',
      headline: 'Ingénieur Fullstack',
      desiredSalaryMin: 65000,
    })
  });
  console.log('PATCH profile status:', patchRes.status);
  const patchData = await patchRes.json();
  console.log('PATCH profile response:', patchData);

  // 3. GET profile after patch
  const profRes = await fetch('http://localhost:3000/api/v1/candidates/me/profile', {
    headers: { 'Cookie': cookieHeader || '' }
  });
  console.log('GET profile after patch status:', profRes.status);
  const profData = await profRes.json();
  console.log('GET profile after patch user:', profData.data?.user);
}

testFlow().catch(console.error);
