import { Compass } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import { documentTitle } from './shared/brand'
import { Spinner } from './shared/ui'
import { useStoreInfo } from './shared/useStoreInfo'
import { CartProvider } from './store/CartContext'
import { StoreLayout } from './store/StoreLayout'
import { AccountPage } from './store/pages/AccountPage'
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './store/pages/AuthPages'
import { CartPage } from './store/pages/CartPage'
import { CheckoutPage } from './store/pages/CheckoutPage'
import { HomePage } from './store/pages/HomePage'
import { OrderDetailPage, OrdersPage } from './store/pages/OrdersPages'
import { ProductPage } from './store/pages/ProductPage'

// A área da dona (com o 3D pesado) é carregada só quando alguém abre /admin:
// o cliente da loja nunca baixa o Three.js.
const AdminApp = lazy(() => import('./admin/AdminApp'))

function NotFound() {
  return (
    <div className="empty card">
      <div className="empty-icon"><Compass size={40}/></div>
      <h2>Página não encontrada</h2>
      <Link to="/" className="btn btn-primary">
        Voltar para a loja
      </Link>
    </div>
  )
}

/** O título da aba do navegador acompanha o nome da loja (inclusive logo depois de a dona trocá-lo). */
function DocumentTitle() {
  const name = useStoreInfo()?.name
  useEffect(() => {
    document.title = documentTitle(name)
  }, [name])
  return null
}

export default function App() {
  return (
    <AuthProvider>
      <DocumentTitle />
      <CartProvider>
        <Routes>
          <Route element={<StoreLayout />}>
            <Route index element={<HomePage />} />
            <Route path="produto/:id" element={<ProductPage />} />
            <Route path="carrinho" element={<CartPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="pedidos" element={<OrdersPage />} />
            <Route path="pedidos/:id" element={<OrderDetailPage />} />
            <Route path="conta" element={<AccountPage />} />
            <Route path="cadastro" element={<RegisterPage />} />
            <Route path="verificar-email" element={<VerifyEmailPage />} />
            <Route path="esqueci-senha" element={<ForgotPasswordPage />} />
            <Route path="redefinir-senha" element={<ResetPasswordPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/entrar" element={<LoginPage />} />
          <Route path="/admin/entrar" element={<LoginPage admin />} />
          <Route
            path="/admin/*"
            element={
              <Suspense fallback={<Spinner label="Abrindo o painel…" />}>
                <AdminApp />
              </Suspense>
            }
          />
        </Routes>
      </CartProvider>
    </AuthProvider>
  )
}
