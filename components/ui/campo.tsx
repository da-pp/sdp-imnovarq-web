import { type InputHTMLAttributes, useId } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  etiqueta: string;
  error?: string;
  ayuda?: string;
};

/** Input con etiqueta, ayuda y error accesibles. */
export function Campo({ etiqueta, error, ayuda, className, ...input }: Props) {
  const id = useId();
  const descripcion = error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="etiqueta text-tinta/60">
        {etiqueta}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={descripcion}
        className="border-b border-tinta/20 bg-transparent py-2 text-base outline-none transition-colors focus:border-salvia aria-[invalid=true]:border-tinta disabled:text-tinta/40"
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-tinta">
          {error}
        </p>
      ) : ayuda ? (
        <p id={`${id}-ayuda`} className="text-xs text-tinta/50">
          {ayuda}
        </p>
      ) : null}
    </div>
  );
}

type PropsSelector = React.SelectHTMLAttributes<HTMLSelectElement> & {
  etiqueta: string;
  opciones: { valor: string; texto: string }[];
};

export function Selector({ etiqueta, opciones, className, ...select }: PropsSelector) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="etiqueta text-tinta/60">
        {etiqueta}
      </label>
      <select
        id={id}
        className="border-b border-tinta/20 bg-transparent py-2 text-base outline-none focus:border-salvia"
        {...select}
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </div>
  );
}

type PropsAreaTexto = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { etiqueta: string; error?: string };

export function AreaTexto({ etiqueta, error, className, ...area }: PropsAreaTexto) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="etiqueta text-tinta/60">
        {etiqueta}
      </label>
      <textarea
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="border border-tinta/20 bg-transparent p-2 text-base outline-none focus:border-salvia aria-[invalid=true]:border-tinta"
        {...area}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-tinta">
          {error}
        </p>
      ) : null}
    </div>
  );
}

