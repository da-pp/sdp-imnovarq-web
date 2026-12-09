import Link from "next/link";

/** Marco de la vista pública del presupuesto: mobile-first, sin la navegación del estudio. */
export default function LayoutPublico({ children }: LayoutProps<"/p">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-tinta px-5 py-4">
        <Link href="/" className="etiqueta text-salvia">
          Innovarq Studio
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
