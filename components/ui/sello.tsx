/** Sello que confirma una aprobación (007 revisión, 008 diseño). */
export function Sello({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="sello self-center border-4 border-salvia px-6 py-2 font-serif text-3xl text-salvia uppercase">
      {children}
    </p>
  );
}
