import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/navbar";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <Navbar />

      <section className="border-b border-slate-200 bg-slate-50">
  <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-2 md:px-10 lg:px-16 lg:py-20">
    
    {/* LEFT TEXT */}
    <div className="flex flex-col justify-center">
      <p className="mb-4 text-sm font-normal tracking-normal text-slate-500">
        ҮЙЛДВЭРЛЭЛИЙН ТӨЛӨВЛӨЛТ · ОНОВЧЛОЛ · ШИЙДВЭР ДЭМЖИХ СИСТЕМ
      </p>

      <h1 className="max-w-2xl text-4xl font-bold leading-tight md:text-5xl">
        Үйлдвэрлэлийн ашиг хамгийн их байх төлөвлөгөөг оновчлох систем
      </h1>

      <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
        Бүтээгдэхүүн, нөөц, үнэ, өртөг болон эрэлтийн өгөгдөлд тулгуурлан
        үйлдвэрлэлийн оновчтой төлөвлөгөөг боловсруулж, шийдвэр гаргалтыг
        дэмжих систем.
      </p>

      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/pages/register"
          className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          Систем ашиглаж эхлэх
        </Link>

        <Link
          href="/pages/login"
          className="rounded-xl border border-slate-300 px-6 py-3 text-sm font-medium text-slate-700 transition hover:bg-white"
        >
          Нэвтрэх
        </Link>
      </div>
    </div>

    {/* RIGHT 3D IMAGE */}
    <div className="relative flex items-center justify-center [perspective:1200px]">

      {/* glow background */}
      <div className="absolute h-72 w-72 rounded-full bg-blue-200/40 blur-3xl"></div>

      {/* device frame */}
      <div
        className="relative rounded-[28px] bg-slate-900 p-3 shadow-2xl transition duration-500 hover:scale-[1.03]"
        style={{
          transform: "rotateY(-14deg) rotateX(8deg)",
          transformStyle: "preserve-3d"
        }}
      >
        <Image
          src="/dashboard.png"
          alt="Системийн харагдац"
          width={1612}
          height={1164}
          className="w-full max-w-lg rounded-[20px]"
        />
      </div>

    </div>

  </div>
</section>

      <section id="about" className="mx-auto max-w-7xl px-6 py-16 md:px-10 lg:px-16">
        <div className="grid gap-10 md:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h2 className="text-3xl font-bold">Системийн зорилго</h2>
            <p className="mt-5 leading-8 text-slate-600">
              Энэхүү системийн зорилго нь үйлдвэрлэлийн байгууллагын нөөц,
              бүтээгдэхүүний өртөг, борлуулалтын үнэ болон зах зээлийн эрэлтийн
              өгөгдөлд тулгуурлан ашиг хамгийн их байх үйлдвэрлэлийн төлөвлөгөөг
              автоматаар тодорхойлоход оршино.
            </p>
            <p className="mt-4 leading-8 text-slate-600">
              Систем нь өгөгдөл бүртгэх, оновчлолын тооцоолол ажиллуулах, үр дүнг
              ойлгомжтой байдлаар харуулах болон өмнөх тооцооллын түүхийг хадгалах
              үндсэн боломжуудтай.
            </p>
          </div>

          <div className="rounded-3xl bg-slate-900 p-8 text-white">
            <h3 className="text-xl font-semibold">Яагаад хэрэгтэй вэ?</h3>
            <ul className="mt-5 space-y-4 text-sm leading-7 text-slate-200">
              <li>• Хязгаарлагдмал нөөцийн нөхцөлд шийдвэр гаргалтыг сайжруулна.</li>
              <li>• Ашиг хамгийн их байх үйлдвэрлэлийн хувилбарыг тодорхойлно.</li>
              <li>• Нөөцийн ашиглалт болон нөөцийн хязгаарлагчийг илрүүлэхэд дэмжлэг үзүүлнэ.</li>
              <li>• Өмнөх үр дүнг хадгалж, дахин шинжлэх боломж олгоно.</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="features" className="bg-slate-50 px-6 py-16 md:px-10 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-3xl font-bold">Системийн үндсэн боломжууд</h2>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <h3 className="text-xl font-semibold">Бүтээгдэхүүний мэдээлэл бүртгэх</h3>
              <p className="mt-3 leading-7 text-slate-600">
                Бүтээгдэхүүний нэр, үнэ, өртөг, нэгж болон үйлдвэрлэлд ашиглах
                нөөцийн мэдээллийг оруулах боломжтой.
              </p>
            </div>

            <div className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <h3 className="text-xl font-semibold">Нөөцийн хүчин чадал тодорхойлох</h3>
              <p className="mt-3 leading-7 text-slate-600">
                Машин, материал болон бусад нөөцийн боломжит хэмжээ, нэгж, төрлийг
                хадгалж, хязгаарлалт болгон ашиглана.
              </p>
            </div>

            <div className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <h3 className="text-xl font-semibold">Эрэлтийн мэдээлэл оруулах</h3>
              <p className="mt-3 leading-7 text-slate-600">
                Бүтээгдэхүүн тус бүрийн эрэлтийн хэмжээг оруулж, үйлдвэрлэлийн дээд
                хязгаарыг тодорхойлно.
              </p>
            </div>

            <div className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <h3 className="text-xl font-semibold">Оновчлолын үр дүн харах</h3>
              <p className="mt-3 leading-7 text-slate-600">
                Үйлдвэрлэх хэмжээ, нийт ашиг, нөөцийн ашиглалт болон өмнөх
                тооцооллын түүхийг харах боломжтой.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="workflow" className="mx-auto max-w-7xl px-6 py-16 md:px-10 lg:px-16">
        <h2 className="text-3xl font-bold">Системийн ажиллагааны дараалал</h2>

        <div className="mt-10 grid gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 p-5">
            <p className="text-sm text-slate-500">Алхам 1</p>
            <h3 className="mt-2 font-semibold">Өгөгдөл оруулах</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Бүтээгдэхүүн, нөөц, эрэлтийн мэдээллийг бүртгэнэ.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 p-5">
            <p className="text-sm text-slate-500">Алхам 2</p>
            <h3 className="mt-2 font-semibold">Математик загвар байгуулах</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Систем MILP загварыг өгөгдөлд тулгуурлан байгуулна.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 p-5">
            <p className="text-sm text-slate-500">Алхам 3</p>
            <h3 className="mt-2 font-semibold">Оновчлол ажиллуулах</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Шийдэгч ашиглан ашиг хамгийн их байх хувилбарыг тооцоолно.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 p-5">
            <p className="text-sm text-slate-500">Алхам 4</p>
            <h3 className="mt-2 font-semibold">Үр дүн гаргах</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Үйлдвэрлэх хэмжээ, ашиг болон нөөцийн ашиглалтыг харуулна.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-slate-900 px-6 py-16 md:px-10 lg:px-16">
        <div className="mx-auto max-w-5xl text-center text-white">
          <h2 className="text-3xl font-bold">
            Үйлдвэрлэлийн төлөвлөгөөг илүү оновчтой түвшинд хүргэе
          </h2>
          <p className="mx-auto mt-4 max-w-2xl leading-8 text-slate-300">
            Өгөгдлөө системд оруулж, ашиг хамгийн их байх үйлдвэрлэлийн төлөвлөгөөг
            автоматаар тооцоолох боломжийг ашиглаарай.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href="/pages/register"
              className="rounded-xl bg-white px-6 py-3 text-sm font-medium text-slate-900 hover:bg-slate-100"
            >
              Бүртгүүлэх
            </Link>
            <Link
              href="/pages/login"
              className="rounded-xl border border-slate-500 px-6 py-3 text-sm font-medium text-white hover:bg-white/10"
            >
              Нэвтрэх
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
