import { View, Text, StyleSheet } from 'react-native';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.brand}>QuickGig</Text>
      <Text style={styles.tagline}>WORKFORCE, ON DEMAND.</Text>
      <Text style={styles.title}>Find the right people. Get the job done.</Text>
      <Text style={styles.body}>Post short-term work requirements and manage your workforce in one place.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA', justifyContent: 'center', padding: 28 },
  brand: { fontSize: 34, fontWeight: '800', color: '#142A43' },
  tagline: { marginTop: 6, letterSpacing: 2, fontSize: 10, color: '#60758A' },
  title: { marginTop: 42, fontSize: 28, lineHeight: 35, fontWeight: '700', color: '#142A43' },
  body: { marginTop: 12, fontSize: 15, lineHeight: 23, color: '#60758A' },
});
