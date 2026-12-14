// Test verify-otp — extrait le vrai code OTP de la DB et le vérifie
const code = process.argv[2] || '083601'

const res = await fetch('http://localhost:4000/api/v1/auth/verify-otp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'am.123.321aaa@gmail.com', otp: code })
})
const data = await res.json()
console.log('Status:', res.status)
console.log('Response:', JSON.stringify(data, null, 2))

