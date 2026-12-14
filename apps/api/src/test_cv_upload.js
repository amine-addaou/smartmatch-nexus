// Test CV upload script
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Create a minimal valid PDF buffer
const pdfHeader = Buffer.from('%PDF-1.4\n1 0 obj\n<</Type /Catalog>>\nendobj\n%%EOF')

async function testUpload() {
  // Step 1: Login
  console.log('--- Logging in ---')
  const loginRes = await fetch('http://localhost:3000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'am.123.321aaa@gmail.com', password: '123456789a@A' }),
  })
  
  const loginData = await loginRes.json()
  console.log('Login status:', loginRes.status, loginData.success ? 'OK' : 'FAILED')
  
  if (!loginRes.ok) {
    console.error('Login failed:', loginData)
    process.exit(1)
  }
  
  // Extract cookie
  const setCookieHeader = loginRes.headers.get('set-cookie')
  const sessionCookie = setCookieHeader?.split(';')[0]
  console.log('Session cookie:', sessionCookie ? sessionCookie.slice(0, 30) + '...' : 'NONE')
  
  // Step 2: Upload CV
  console.log('\n--- Uploading CV ---')
  const formData = new FormData()
  const blob = new Blob([pdfHeader], { type: 'application/pdf' })
  formData.append('file', blob, 'curriculum_vitae.pdf')
  
  const uploadRes = await fetch('http://localhost:3000/api/v1/candidates/me/documents', {
    method: 'POST',
    headers: { Cookie: sessionCookie },
    body: formData,
  })
  
  const uploadText = await uploadRes.text()
  console.log('Upload status:', uploadRes.status)
  console.log('Upload response:', uploadText)
  
  // Step 3: Check DB
  console.log('\n--- Test complete ---')
  if (uploadRes.ok) {
    console.log('✅ CV upload SUCCESS!')
    const data = JSON.parse(uploadText)
    console.log('Document ID:', data.data?.document?.id)
  } else {
    console.log('❌ CV upload FAILED')
    console.log('Error details:', uploadText)
  }
}

testUpload().catch(console.error)

