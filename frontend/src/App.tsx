import { ConfigProvider, Layout, Typography, theme } from 'antd';

const { Header, Content } = Layout;
const { Title, Text } = Typography;

/**
 * Placeholder root component for Track B's frontend scaffold.
 *
 * Real pages (Homepage, Deals, Individual Investor, Stock — PRD §11) are
 * built in Phase 1 (Agent 3), against the OpenAPI contract locked at
 * docs/contracts/openapi.yaml. Dark mode only, per PRD §3/NG7 — hence the
 * fixed `darkAlgorithm` here rather than a light/dark toggle.
 */
function App() {
  return (
    <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>
      <Layout style={{ minHeight: '100vh' }}>
        <Header>
          <Title level={4} style={{ color: '#fff', margin: 0, lineHeight: '64px' }}>
            Bulk/Block Deal Analytics
          </Title>
        </Header>
        <Content style={{ padding: 24 }}>
          <Text>Frontend scaffold — pages built in Phase 1.</Text>
        </Content>
      </Layout>
    </ConfigProvider>
  );
}

export default App;
