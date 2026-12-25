import Link from "next/link";

export default function Navbar() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 md:px-10 lg:px-16">
        <Link href="/" className="text-lg font-bold text-slate-900">
          Үйлдвэрлэлийн төлөвлөлтийн систем
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <a href="#about" className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Танилцуулга
          </a>
          <a href="#features" className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Боломжууд
          </a>
          <a href="#workflow" className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Дараалал
          </a>
          <Link href="/pages/login" className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Нэвтрэх
          </Link>
          <Link
            href="/pages/register"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Бүртгүүлэх
          </Link>
        </nav>
      </div>
    </header>
  );
}