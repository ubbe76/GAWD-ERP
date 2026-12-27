import { OLD_COPY, OLD_COPY_LOGIN } from "../../lib/oldCopy";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return <LoginForm copyLogin={OLD_COPY ? OLD_COPY_LOGIN : undefined} />;
}
