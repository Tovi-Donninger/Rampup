import { Suspense } from 'react';
import LoginForm from './login-form';

export const metadata = { title: 'Sign in | Rampup' };

export default function LoginPage() {
  return (
    <Suspense fallback={<main><h1>Rampup</h1></main>}>
      <LoginForm />
    </Suspense>
  );
}
