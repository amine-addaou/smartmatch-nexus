// Test resend-verification OTP endpoint
const res = await fetch('http://localhost:4000/api/v1/auth/resend-verification', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'am.123.321aaa@gmail.com' })
})
const data = await res.json()
console.log('Status:', res.status)
console.log('Response:', JSON.stringify(data, null, 2))

