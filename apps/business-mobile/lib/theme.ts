import { StyleSheet } from 'react-native';

/**
 * Business-side design tokens — bright blue / indigo system matching the
 * QuickGig business prototype (dark-navy text on a light blue-grey surface).
 */
export const colors = {
  bg: '#F3F5FB',
  surface: '#FFFFFF',
  card: '#FFFFFF',
  input: '#F8F9FC',
  line: '#E2E8F2',
  lineInput: '#E0E6F0',
  brand: '#1C3269',
  accent: '#3158C8',
  accentSoft: '#E9EEFF',
  accentMid: '#B9C9FF',
  ink: '#1A2B4C',
  inkDark: '#20365D',
  muted: '#6C7891',
  mutedDim: '#8290A7',
  success: '#087E70',
  successBg: '#E6F5F3',
  warn: '#B45309',
  warnBg: '#FEF3C7',
  error: '#C0392B',
  errorBg: '#FEF0EE',
  hero: '#1D3267',
  heroLine: '#2A4080',
  badgePending: '#E9EEFF',
  badgePendingText: '#3158C8',
  badgeActive: '#E6F5F3',
  badgeActiveText: '#087E70',
  badgeCancelled: '#FEF0EE',
  badgeCancelledText: '#C0392B',
  badgeFilled: '#FEF3C7',
  badgeFilledText: '#B45309',
  disabled: '#B0B8CC',
} as const;

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 54, paddingBottom: 110 },

  // brand
  brand: { fontSize: 28, fontWeight: '900', letterSpacing: -0.5, color: colors.brand },
  brandDot: { color: colors.accent },
  eyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: colors.accent, marginTop: 5 },

  // headings
  title: { fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.5, color: colors.ink, marginTop: 18 },
  subtitle: { fontSize: 13, lineHeight: 20, color: colors.muted, marginTop: 7 },
  section: { fontSize: 16, fontWeight: '900', letterSpacing: -0.2, color: colors.ink, marginTop: 22, marginBottom: 6 },

  // hero banner
  hero: { backgroundColor: colors.hero, borderRadius: 22, padding: 20, marginTop: 20 },
  heroEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.4, color: colors.accentMid },
  heroTitle: { fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4, color: '#FFFFFF', marginTop: 10 },

  // stats grid
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  statTile: {
    width: '48%',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  statValue: { fontSize: 24, fontWeight: '900', color: colors.accent },
  statLabel: { fontSize: 11, color: colors.muted, marginTop: 4, fontWeight: '600' },

  // cards
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardTitle: { fontSize: 16, fontWeight: '900', letterSpacing: -0.2, color: colors.inkDark, marginTop: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  muted: { fontSize: 12.5, lineHeight: 19, color: colors.muted, marginTop: 6 },
  pay: { fontSize: 14, fontWeight: '900', color: colors.accent },

  // badges / pills
  pill: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },

  // row helpers
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  spaceBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  // buttons
  button: { padding: 13, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flex: 1, marginTop: 10 },
  buttonPrimary: { backgroundColor: colors.accent },
  buttonSecondary: { backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentMid },
  buttonDanger: { backgroundColor: '#FEF0EE', borderWidth: 1, borderColor: '#F0BEBC' },
  buttonDisabled: { backgroundColor: colors.line },
  buttonText: { fontWeight: '900', fontSize: 12.5, letterSpacing: 0.1 },
  buttonTextWhite: { color: '#FFFFFF' },
  buttonTextAccent: { color: colors.accent },
  buttonTextDanger: { color: colors.error },
  buttonTextDisabled: { color: colors.disabled },

  // form fields
  fieldWrap: { marginTop: 10 },
  label: { fontSize: 10, fontWeight: '900', letterSpacing: 0.9, color: colors.mutedDim, marginBottom: 7 },
  input: {
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: colors.lineInput,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.ink,
    fontSize: 13.5,
  },
  inputError: { borderColor: colors.error },
  errorText: { fontSize: 11, color: colors.error, marginTop: 5, fontWeight: '700' },
  multiline: { height: 90, textAlignVertical: 'top' },

  // toggles (meals / transport)
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  toggleBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.accentMid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBoxActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleLabel: { fontSize: 13, color: colors.ink, fontWeight: '600', flex: 1 },

  // success / info notice
  notice: { borderRadius: 12, padding: 12, marginTop: 10 },
  noticeSuccess: { backgroundColor: colors.successBg },
  noticeSuccessText: { color: colors.success, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  noticeInfo: { backgroundColor: colors.accentSoft },
  noticeInfoText: { color: colors.accent, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  noticeWarn: { backgroundColor: colors.warnBg },
  noticeWarnText: { color: colors.warn, fontSize: 12, fontWeight: '700', lineHeight: 18 },

  // stars
  starRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  star: { fontSize: 24, color: colors.accentMid },
  starActive: { color: '#F5A623' },

  // bottom nav
  navBar: {
    height: 68,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: 'row',
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  navGlyph: { fontSize: 18, color: colors.mutedDim, lineHeight: 22 },
  navGlyphActive: { color: colors.accent },
  navLabel: { fontSize: 9, fontWeight: '800', color: colors.mutedDim, marginTop: 2, letterSpacing: 0.3 },
  navLabelActive: { color: colors.accent },

  // loading overlay
  overlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(10,20,50,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99,
  },

  // empty state
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 28,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  emptyIcon: { fontSize: 36, marginBottom: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  emptyBody: { fontSize: 12.5, color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 19 },

  // quick action tiles on overview
  actionGrid: { flexDirection: 'row', gap: 10, marginTop: 10 },
  actionTile: {
    flex: 1,
    backgroundColor: colors.accentSoft,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  actionGlyph: { fontSize: 22, color: colors.accent },
  actionLabel: { fontSize: 11, fontWeight: '800', color: colors.accent, textAlign: 'center' },
});
