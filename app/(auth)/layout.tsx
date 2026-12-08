import Link from "next/link";

/** Marco de las pantallas de acceso: mobile-first, una columna. */
export default function LayoutAuth({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col justify-between gap-6 bg-tinta px-6 py-8 text-marfil md:w-2/5 md:px-12 md:py-16">
        <Link href="/" className="etiqueta text-salvia">
          Innovarq Studio
        </Link>
        <p className="hidden max-w-xs font-serif text-4xl leading-tight md:block">Cada obra, en un solo lugar.</p>
        <span className="hidden text-xs text-marfil/40 md:block">Gestión de obras</span>
      </aside>
      <main className="flex flex-1 items-start justify-center px-6 py-10 md:items-center md:px-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
