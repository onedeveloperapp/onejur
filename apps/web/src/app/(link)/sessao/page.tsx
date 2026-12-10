import { ButtonLink } from "../../../ui/button.tsx";

// The third result of the interceptor: the token expired and its renewal did not answer. Never the sign-in page.
export default function SessionUnconfirmed() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-text-primary-dark text-xl font-extrabold">Não foi possível confirmar a sua sessão agora</h1>
      <p className="text-text-secondary-dark">A sua conta continua aberta. Tente de novo em alguns segundos.</p>
      <ButtonLink href="/inicio" variant="outline" className="self-start">
        Tentar de novo
      </ButtonLink>
    </div>
  );
}
