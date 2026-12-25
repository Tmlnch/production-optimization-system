# Optimy

Optimy нь үйлдвэрлэлийн төлөвлөлт, нөөцийн удирдлага, эрэлтийн тооцоолол, оновчлолын модультай Next.js application юм. Өгөгдөл MongoDB-д хадгалагдаж, оновчлолын тооцоолол нь тусдаа Python service биш, шууд Node.js орчинд `glpk.js` ашиглан ажилладаг.

## Tech Stack

- Next.js 16
- React 19
- MongoDB + Mongoose
- GLPK (`glpk.js`) MILP solver

## Environment Variables

Дараах хувьсагчууд шаардлагатай:

```bash
MONGODB_URI=your-mongodb-connection-string
JWT_SECRET=your-secret
```

`.env*` файлууд `.gitignore`-д орсон байгаа.

## Run Locally

Dependency суулгах:

```bash
npm install
```

Development server асаах:

```bash
npm run dev
```

Browser дээр `http://localhost:3000` нээж ажиллуулна.

## Seed Data

Туршилтын өгөгдөл оруулах шаардлагатай бол:

```bash
npm run seed:factory
```

Seed болон reset скрипт ажиллуулахын өмнө `.env.local` файлд `MONGODB_URI` болон
туршилтын хэрэглэгчийн `SEED_USER_ID` утгыг тохируулна. Эдгээр скрипт өгөгдөл
устгаж болзошгүй тул зөвхөн туршилтын сан дээр ажиллуулна.

## Optimization

- Optimization API нь `app/api/optimize/route.js`-д байрладаг.
- MILP solver implementation нь `lib/milp.js`-д байна.
- Greedy algorithm нь `lib/greedy.js`-д байна.
- Тусдаа FastAPI/Python optimizer service ашиглахаа больсон.

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run seed:factory
```
