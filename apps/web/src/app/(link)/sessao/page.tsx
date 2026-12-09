import Link from "next/link";

// The third result of the interceptor: the token expired and its renewal did not answer. Never the sign-in page.
export default function SessionUnconfirmed() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Não foi possível confirmar a sua sessão agora</h1>
      <p className="text-neutral-600">A sua conta continua aberta. Tente de novo em alguns segundos.</p>
      <Link href="/inicio" className="font-medium underline">
        Tentar de novo
      </Link>
    </div>
  );
}
