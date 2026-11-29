// Use the project URL and publishable key from the Supabase Dashboard.
const supabaseConfig = Object.freeze({
  url: 'https://swgmrewjmbdmpbpmnutp.supabase.co',
  publishableKey: 'sb_publishable_s3XxhVNFjAZ8Z4-pBBLQOA_5cUnDNqE'
});

const supabaseUrl = supabaseConfig.url.replace(/\/+$/, '');
const publicDocumentBucket = 'td-public-documents';
// Enable after deploying the submit-support function and setting its secrets.
const enableProtectedSupport = true;
const turnstileSiteKey = enableProtectedSupport ? '0x4AAAAAAGYOaWtyUevyo39i' : '';
const documentGroups = Object.freeze({
  'bien-tan': 'Biến tần',
  'nang-luong': 'Năng lượng',
  'thang-may': 'Thang máy'
});

function documentName(key) {
  const match = /^[a-f0-9-]+--([a-f0-9]+)\.[a-z]+$/.exec(key);
  if (!match || match[1].length % 2 !== 0) return key;
  const bytes = Uint8Array.from(match[1].match(/../g), chunk => parseInt(chunk, 16));
  return new TextDecoder().decode(bytes);
}
const useSupabase = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)
  && supabaseConfig.publishableKey.startsWith('sb_publishable_');
