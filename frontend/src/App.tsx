import { ConfigProvider } from 'antd';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layout/AppLayout';
import { HomePage } from './pages/HomePage';
import { DealsPage } from './pages/DealsPage';
import { InvestorPage } from './pages/InvestorPage';
import { StockPage } from './pages/StockPage';
import { antdThemeConfig } from './theme';

/**
 * App root: dark-mode-only (PRD §3/NG7), desktop-first (§3/NG6) layout
 * with the 4 pages from PRD §11, routed with react-router-dom.
 */
function App() {
  return (
    <ConfigProvider theme={antdThemeConfig}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/investors/:id" element={<InvestorPage />} />
            <Route path="/stocks/:symbol" element={<StockPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
