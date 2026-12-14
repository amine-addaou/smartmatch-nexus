async function test() {
  const loginRes = await fetch("http://localhost:4000/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "am.123.321aaa@gmail.com", password: "123456789a@A" })
  });
  console.log("Login set-cookie:", loginRes.headers.get("set-cookie"));
  const cookie = loginRes.headers.get("set-cookie");

  const profRes = await fetch("http://localhost:4000/api/v1/candidates/me/profile", {
    headers: { "Cookie": cookie }
  });
  console.log("Profile status:", profRes.status);
  console.log("Profile set-cookie:", profRes.headers.get("set-cookie"));
}
test().catch(console.error);

