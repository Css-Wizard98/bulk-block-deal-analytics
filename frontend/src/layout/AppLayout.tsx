import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Layout, Menu, Typography } from 'antd';

const { Header, Content } = Layout;
const { Title } = Typography;

const NAV_ITEMS = [
  { key: '/', label: 'Home' },
  { key: '/deals', label: 'Deals' },
];

/** Desktop-first app shell (PRD §3 NG6) with top nav — Home and Deals are
 * the two directly-navigable pages; Investor and Stock pages (PRD §11)
 * are reached by following links from deals/home rather than a nav item,
 * since the contract has no name/symbol search endpoint to jump to one
 * directly (see final report's flagged contract gap). */
export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const selectedKey = location.pathname.startsWith('/deals') ? '/deals' : '/';

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        <Title level={4} style={{ color: '#fff', margin: 0, whiteSpace: 'nowrap' }}>
          Bulk/Block Deal Analytics
        </Title>
        <Menu
          theme="dark"
          mode="horizontal"
          selectedKeys={[selectedKey]}
          items={NAV_ITEMS}
          onClick={({ key }) => navigate(key)}
          style={{ flex: 1, minWidth: 0 }}
        />
      </Header>
      <Content style={{ padding: 24 }}>
        <Outlet />
      </Content>
    </Layout>
  );
}
