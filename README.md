# Optimy

**Production Planning and Optimization System**

Optimy helps manufacturers decide how many units of each product to make given demand, material stock, machine time, and labor availability. Compare five planning methods, including MILP and Greedy, by profit, resource use, and unmet demand. Review the production schedule and cutting plan before saving a plan.

**Үйлдвэрлэлийн төлөвлөлт, оновчлолын систем**

Optimy нь эрэлт, материалын нөөц, төхөөрөмж болон ажиллах хүчний цагт багтаан бүтээгдэхүүн бүрээс хэдэн ширхэг үйлдвэрлэхийг тооцно. MILP, Greedy зэрэг таван аргыг ашиг, нөөцийн ашиглалт, хангагдаагүй эрэлтээр харьцуулж, ажлын хуваарь болон материалын зүсэлтийг шалгаад төлөвлөгөөгөө хадгална.

**Tech stack · Технологи:** Next.js 16 · React 19 · Tailwind CSS · MongoDB · Mongoose · GLPK

## Quick start · Ажиллуулах

Node.js 20.19+ · npm · MongoDB

```bash
git clone https://github.com/Tmlnch/production-optimization-system.git
cd production-optimization-system
npm ci
```

Create `.env.local` with your own values. · `.env.local` файл үүсгэж өөрийн утгуудыг оруулна.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/optimy_demo
JWT_SECRET=replace_with_a_random_secret
```

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000) in your browser. · Хөтчөөрөө [localhost:3000](http://localhost:3000) хаяг руу орно.

**Demo without MongoDB · MongoDB-гүй жишээ:** `npm run demo:milp`
