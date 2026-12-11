/** The deployment this code belongs to. Vercel sets VERCEL_DEPLOYMENT_ID at build and run time; locally it is "local". */
export const DEPLOYMENT_ID = process.env.NEXT_PUBLIC_DEPLOYMENT_ID || "local";
