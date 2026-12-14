import { updateCandidateProfileSchema } from "@smartmatch/shared";

try {
  const parsed = updateCandidateProfileSchema.parse({
    firstName: "Amine",
    lastName: "Addaou",
    avatarUrl: "data:image/png;base64,123",
    phoneNumber: "+33612345678",
    currentCity: "Paris",
    currentCountry: "France",
    headline: "Ingenieur Fullstack",
    desiredSalaryMin: 65000,
  });
  console.log("Parsed keys:", Object.keys(parsed));
} catch (e) {
  console.error("Zod error:", e);
}
