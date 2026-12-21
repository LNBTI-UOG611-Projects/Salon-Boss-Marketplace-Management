import type { HelpTopic } from '@bossone/shared';

/**
 * Help Centre articles (design H09), in English and Sinhala.
 * Answers describe how this website really works; keep them in step when a flow changes.
 * `popular` articles are shown first on the Help Centre page.
 */
export interface HelpArticle {
  id: string;
  topic: HelpTopic;
  popular?: boolean;
  q: { en: string; si: string };
  a: { en: string; si: string };
  /** Optional link shown under the answer. */
  link?: { href: string; en: string; si: string };
}

export const HELP_ARTICLES: HelpArticle[] = [
  /* ---------- Account & profile ---------- */
  {
    id: 'reset-password',
    topic: 'ACCOUNT',
    popular: true,
    q: { en: 'How do I reset my password?', si: 'මගේ මුරපදය යළි සකසන්නේ කෙසේද?' },
    a: {
      en: 'On the sign-in page choose “Forgot password?” and enter the email address of your salon account. We email you a secure link; open it and choose a new password. The link works once and expires after a short time. If the email does not arrive, check your spam folder or send us a support request.',
      si: 'පුරනය වීමේ පිටුවේ “මුරපදය අමතකද?” තෝරා ඔබගේ සැලෝන් ගිණුමේ ඊමේල් ලිපිනය ඇතුළත් කරන්න. අපි ඔබට ආරක්ෂිත සබැඳියක් ඊමේල් කරමු; එය විවෘත කර නව මුරපදයක් තෝරන්න. සබැඳිය එක් වරක් පමණක් ක්‍රියා කරන අතර කෙටි කාලයකින් කල් ඉකුත් වේ. ඊමේල් නොලැබුණොත් spam ෆෝල්ඩරය බලන්න, නැතහොත් අපට සහාය ඉල්ලීමක් එවන්න.',
    },
    link: { href: '/forgot-password', en: 'Reset my password', si: 'මුරපදය යළි සකසන්න' },
  },
  {
    id: 'salon-locations',
    topic: 'ACCOUNT',
    popular: true,
    q: { en: 'How can I update my salon locations?', si: 'මගේ සැලෝන් ස්ථාන යාවත්කාලීන කරන්නේ කෙසේද?' },
    a: {
      en: 'Go to My Account › My Salons. You can edit a salon’s details or add another branch there. Delivery addresses for each branch are under My Account › Addresses, and you choose the branch at checkout. New salons are checked by our team before they are approved; you can see the status on the same page.',
      si: 'මගේ ගිණුම › මගේ සැලෝන් වෙත යන්න. එහිදී සැලෝනයක විස්තර සංස්කරණය කිරීමට හෝ තවත් ශාඛාවක් එක් කිරීමට හැකිය. එක් එක් ශාඛාවේ බෙදාහැරීමේ ලිපින මගේ ගිණුම › ලිපින යටතේ ඇති අතර, ගෙවීමේදී ශාඛාව තෝරනු ලැබේ. නව සැලෝන අනුමත කිරීමට පෙර අපගේ කණ්ඩායම පරීක්ෂා කරයි; තත්ත්වය එම පිටුවේම දැකිය හැක.',
    },
    link: { href: '/account/salons', en: 'Open My Salons', si: 'මගේ සැලෝන් විවෘත කරන්න' },
  },
  {
    id: 'why-verify',
    topic: 'ACCOUNT',
    q: { en: 'Why do I need to verify my account?', si: 'මගේ ගිණුම තහවුරු කළ යුත්තේ ඇයි?' },
    a: {
      en: 'BOSSONE.LK sells professional salon products at wholesale prices, so we confirm that each account belongs to a real salon or beauty professional. Upload your ID and salon documents under My Account › Verification. You can browse while we check them; we let you know as soon as your account is verified.',
      si: 'BOSSONE.LK වෘත්තීය සැලෝන් නිෂ්පාදන තොග මිලට විකුණන නිසා, සෑම ගිණුමක්ම සැබෑ සැලෝනයකට හෝ රූපලාවණ්‍ය වෘත්තිකයෙකුට අයත් බව අපි තහවුරු කරමු. මගේ ගිණුම › තහවුරු කිරීම යටතේ ඔබගේ හැඳුනුම්පත සහ සැලෝන් ලේඛන උඩුගත කරන්න. අපි ඒවා පරීක්ෂා කරන අතරතුර ඔබට නිෂ්පාදන බැලිය හැක; ගිණුම තහවුරු වූ වහාම අපි ඔබට දන්වන්නෙමු.',
    },
    link: { href: '/account/verification', en: 'Open Verification', si: 'තහවුරු කිරීම විවෘත කරන්න' },
  },

  /* ---------- Shopping preferences ---------- */
  {
    id: 'favourite-brands',
    topic: 'SHOPPING',
    popular: true,
    q: { en: 'How do I change my favourite brands?', si: 'මගේ ප්‍රියතම වෙළඳ නාම වෙනස් කරන්නේ කෙසේද?' },
    a: {
      en: 'Your hair interests and favourite brands decide what you see in My Picks. Open My Account → Shopping Preferences, tick or untick interests and brands, choose how often you restock, then press “Save Changes”. Your homepage updates straight away.',
      si: 'ඔබේ කෙස් උනන්දුව සහ ප්‍රියතම වෙළඳ නාම අනුව මගේ තේරීම් හි ඔබට පෙනෙන දේ තීරණය වේ. මගේ ගිණුම → සාප්පු මනාප විවෘත කර උනන්දුව සහ වෙළඳ නාම තෝරන්න හෝ ඉවත් කරන්න, නැවත තොග ගන්නා වාර ගණන තෝරා “වෙනස්කම් සුරකින්න” ඔබන්න. ඔබේ මුල් පිටුව වහාම යාවත්කාලීන වේ.',
    },
    link: { href: '/account/preferences', en: 'Open Shopping Preferences', si: 'සාප්පු මනාප විවෘත කරන්න' },
  },
  {
    id: 'reorder',
    topic: 'SHOPPING',
    q: { en: 'How do I reorder products I buy often?', si: 'මා නිතර මිලදී ගන්නා නිෂ්පාදන නැවත ඇණවුම් කරන්නේ කෙසේද?' },
    a: {
      en: 'Open My Orders and press “Reorder all” on an earlier order: every product that is still available goes back into your cart at today’s price. You can also open Buy Again to restock anything you bought before, or keep a list in My Regular Products and add everything available to the cart in one tap.',
      si: 'මගේ ඇණවුම් විවෘත කර පෙර ඇණවුමක “සියල්ල නැවත ඇණවුම් කරන්න” ඔබන්න: තවමත් ලබාගත හැකි සෑම නිෂ්පාදනයක්ම අද මිලට ඔබගේ කරත්තයට එක් වේ. නැවත මිලදී ගන්න පිටුවෙන් පෙර මිලදී ගත් ඕනෑම දෙයක් ඉක්මනින් නැවත ගත හැකිය, නැතහොත් මගේ නිතිපතා නිෂ්පාදන ලැයිස්තුවක් තබා ලබාගත හැකි සියල්ල එක් තට්ටුවකින් කරත්තයට එක් කළ හැකිය.',
    },
    link: { href: '/orders', en: 'Open My Orders', si: 'මගේ ඇණවුම් විවෘත කරන්න' },
  },
  {
    id: 'moq',
    topic: 'SHOPPING',
    q: { en: 'What does “minimum order” mean?', si: '“අවම ඇණවුම” යනු කුමක්ද?' },
    a: {
      en: 'Each product shows the smallest quantity you can order (for example 3 units or 2 packs). Many products also have volume prices: the more you buy, the lower the price per unit. The cart always shows the price for the quantity you chose.',
      si: 'සෑම නිෂ්පාදනයකම ඔබට ඇණවුම් කළ හැකි අවම ප්‍රමාණය පෙන්වයි (උදා: ඒකක 3ක් හෝ ඇසුරුම් 2ක්). බොහෝ නිෂ්පාදනවලට තොග මිලද ඇත: වැඩියෙන් ගන්නා තරමට ඒකක මිල අඩු වේ. ඔබ තෝරාගත් ප්‍රමාණයට අදාළ මිල කරත්තයේ සැමවිටම පෙන්වයි.',
    },
  },

  /* ---------- Products & brands ---------- */
  {
    id: 'genuine',
    topic: 'PRODUCTS',
    q: { en: 'Are the products genuine?', si: 'නිෂ්පාදන සත්‍ය ඒවාද?' },
    a: {
      en: 'Yes. We buy from the brands’ authorised importers and distributors in Sri Lanka, and every order is checked by our quality team before it leaves the warehouse. If anything looks wrong when it arrives, message us in that order’s chat with a photo.',
      si: 'ඔව්. අපි ශ්‍රී ලංකාවේ වෙළඳ නාමවල බලයලත් ආනයනකරුවන්ගෙන් සහ බෙදාහරින්නන්ගෙන් මිලදී ගන්නා අතර, සෑම ඇණවුමක්ම ගබඩාවෙන් පිටවීමට පෙර අපගේ ගුණාත්මක කණ්ඩායම පරීක්ෂා කරයි. ලැබුණු විට යමක් වැරදි ලෙස පෙනේ නම්, ඡායාරූපයක් සමඟ එම ඇණවුමේ කතාබහෙන් අපට පණිවිඩයක් එවන්න.',
    },
  },
  {
    id: 'out-of-stock',
    topic: 'PRODUCTS',
    q: { en: 'A product is out of stock. What can I do?', si: 'නිෂ්පාදනයක් තොගයේ නැත. මට කළ හැක්කේ කුමක්ද?' },
    a: {
      en: 'Press “Notify me” to save it to your wishlist, so it is easy to find again. Stock is updated live, and some products show the expected restock date. For larger quantities or urgent needs, send us a support request and we will check with the distributor.',
      si: 'එය ඔබගේ කැමති ලැයිස්තුවට සුරැකීමට “මට දන්වන්න” ඔබන්න; එවිට නැවත සොයාගැනීම පහසුය. තොගය සජීවීව යාවත්කාලීන වන අතර සමහර නිෂ්පාදනවල නැවත තොග පැමිණෙන දිනය පෙන්වයි. විශාල ප්‍රමාණ හෝ හදිසි අවශ්‍යතා සඳහා සහාය ඉල්ලීමක් එවන්න; අපි බෙදාහරින්නා සමඟ පරීක්ෂා කරන්නෙමු.',
    },
  },
  {
    id: 'damaged',
    topic: 'PRODUCTS',
    q: { en: 'Something in my delivery is damaged or missing.', si: 'මගේ බෙදාහැරීමේ යමක් හානි වී හෝ අඩු වී ඇත.' },
    a: {
      en: 'Open the order in My Orders and press “Order chat”. Tell us what is wrong and attach a photo of the product and the box. Our team replies in the same chat with the next steps, such as a replacement or a credit.',
      si: 'මගේ ඇණවුම් හි ඇණවුම විවෘත කර “ඇණවුම් කතාබහ” ඔබන්න. වැරැද්ද කුමක්දැයි කියා නිෂ්පාදනයේ සහ පෙට්ටියේ ඡායාරූපයක් අමුණන්න. ප්‍රතිස්ථාපනයක් හෝ බැර කිරීමක් වැනි ඊළඟ පියවර අපගේ කණ්ඩායම එම කතාබහේදීම පිළිතුරු දෙයි.',
    },
    link: { href: '/orders', en: 'Open My Orders', si: 'මගේ ඇණවුම් විවෘත කරන්න' },
  },

  /* ---------- Payments ---------- */
  {
    id: 'payment-methods',
    topic: 'PAYMENTS',
    popular: true,
    q: { en: 'Which payment methods can I use?', si: 'මට භාවිත කළ හැකි ගෙවීම් ක්‍රම මොනවාද?' },
    a: {
      en: 'At checkout you can choose cash on delivery (for orders up to the limit shown there) or online card payment through PayHere. Bank transfer appears at checkout when it is available, with our bank details and your order number as the reference.',
      si: 'ගෙවීමේදී ඔබට භාණ්ඩ ලැබුණු විට මුදල් ගෙවීම (එහි පෙන්වන සීමාව දක්වා ඇණවුම් සඳහා) හෝ PayHere හරහා කාඩ්පත් ගෙවීම තෝරාගත හැක. බැංකු මාරුව ලබාගත හැකි විට, අපගේ බැංකු විස්තර සහ යොමුව ලෙස ඔබගේ ඇණවුම් අංකය සමඟ ගෙවීමේදී පෙන්වයි.',
    },
  },
  {
    id: 'delivery-fee',
    topic: 'PAYMENTS',
    q: { en: 'How much is delivery?', si: 'බෙදාහැරීමේ ගාස්තුව කීයද?' },
    a: {
      en: 'Orders above the free-delivery amount shown in your cart and at checkout are delivered free. Smaller orders have a fixed delivery fee, which is added before you pay. You always see the final total before you place the order.',
      si: 'ඔබගේ කරත්තයේ සහ ගෙවීමේදී පෙන්වන නොමිලේ බෙදාහැරීමේ මුදලට වඩා වැඩි ඇණවුම් නොමිලේ බෙදාහරිනු ලැබේ. කුඩා ඇණවුම්වලට ස්ථාවර බෙදාහැරීමේ ගාස්තුවක් ඇති අතර, එය ගෙවීමට පෙර එක් වේ. ඇණවුම තැබීමට පෙර අවසාන එකතුව ඔබට සැමවිටම පෙනේ.',
    },
  },
  {
    id: 'card-failed',
    topic: 'PAYMENTS',
    q: { en: 'My card payment did not go through.', si: 'මගේ කාඩ්පත් ගෙවීම සාර්ථක වූයේ නැත.' },
    a: {
      en: 'Your order is kept and waits for payment. Open it from My Orders and press “Pay now” to try again with the same or another card. We only start preparing an online-payment order after the payment is confirmed.',
      si: 'ඔබගේ ඇණවුම රඳවා තබා ගෙවීම සඳහා රැඳී සිටී. මගේ ඇණවුම් වෙතින් එය විවෘත කර එම හෝ වෙනත් කාඩ්පතකින් නැවත උත්සාහ කිරීමට “දැන් ගෙවන්න” ඔබන්න. ගෙවීම තහවුරු වූ පසුව පමණක් අපි ඔන්ලයින් ගෙවීම් ඇණවුමක් සූදානම් කිරීම ආරම්භ කරමු.',
    },
  },

  /* ---------- Website ---------- */
  {
    id: 'track-order',
    topic: 'WEBSITE',
    q: { en: 'How do I track my order?', si: 'මගේ ඇණවුම ලුහුබඳින්නේ කෙසේද?' },
    a: {
      en: 'Open My Orders and press “Track order”. The page shows each step (placed, picked, quality checked, out for delivery, delivered) and updates by itself. If you opened the order’s chat, status changes also appear there.',
      si: 'මගේ ඇණවුම් විවෘත කර “ඇණවුම ලුහුබඳින්න” ඔබන්න. පිටුව සෑම පියවරක්ම (තැබූ, තෝරාගත්, ගුණාත්මකභාවය පරීක්ෂා කළ, බෙදාහැරීමට පිටත් වූ, බෙදාහැරුණු) පෙන්වන අතර ස්වයංක්‍රීයව යාවත්කාලීන වේ. ඔබ ඇණවුමේ කතාබහ විවෘත කළා නම්, තත්ත්ව වෙනස්කම් එහිද පෙන්වයි.',
    },
  },
  {
    id: 'cancel-order',
    topic: 'WEBSITE',
    q: { en: 'Can I cancel an order?', si: 'මට ඇණවුමක් අවලංගු කළ හැකිද?' },
    a: {
      en: 'Yes, until we start picking it: open My Orders and press “Cancel order”. The reserved stock is released and online payments are refunded. Once picking has started the button disappears; message us in the order chat and we will help.',
      si: 'ඔව්, අපි එය තෝරා ගැනීම ආරම්භ කරන තුරු: මගේ ඇණවුම් විවෘත කර “ඇණවුම අවලංගු කරන්න” ඔබන්න. වෙන් කළ තොගය නිදහස් වන අතර ඔන්ලයින් ගෙවීම් ආපසු ගෙවනු ලැබේ. තෝරා ගැනීම ආරම්භ වූ පසු බොත්තම නොපෙනේ; ඇණවුම් කතාබහෙන් අපට පණිවිඩයක් එවන්න, අපි උදව් කරන්නෙමු.',
    },
  },
  {
    id: 'language-theme',
    topic: 'WEBSITE',
    q: { en: 'How do I switch to Sinhala or dark mode?', si: 'සිංහල හෝ අඳුරු ප්‍රකාරයට මාරු වන්නේ කෙසේද?' },
    a: {
      en: 'Use the 🌐 language button and the sun / moon button at the top of every page. On a phone, open the menu (☰) to find both. The website remembers your choice.',
      si: 'සෑම පිටුවකම ඉහළින් ඇති 🌐 භාෂා බොත්තම සහ හිරු / සඳ බොත්තම භාවිත කරන්න. දුරකථනයේදී දෙකම සොයාගැනීමට මෙනුව (☰) විවෘත කරන්න. වෙබ් අඩවිය ඔබගේ තේරීම මතක තබා ගනී.',
    },
  },

  /* ---------- Other ---------- */
  {
    id: 'contact',
    topic: 'OTHER',
    q: { en: 'How do I contact the BOSSONE team?', si: 'BOSSONE කණ්ඩායම අමතන්නේ කෙසේද?' },
    a: {
      en: 'For a question about an order, open the order and use “Order chat”, so our team sees all its details. For anything else, send a support request; replies appear in My Support Requests. You can also call us during working hours.',
      si: 'ඇණවුමක් පිළිබඳ ප්‍රශ්නයක් සඳහා, ඇණවුම විවෘත කර “ඇණවුම් කතාබහ” භාවිත කරන්න; එවිට අපගේ කණ්ඩායමට එහි සියලු විස්තර පෙනේ. වෙනත් ඕනෑම දෙයක් සඳහා සහාය ඉල්ලීමක් එවන්න; පිළිතුරු මගේ සහාය ඉල්ලීම් හි පෙන්වයි. වැඩ කරන වේලාවන්හිදී අපට ඇමතීමටද හැකිය.',
    },
    link: { href: '/support/requests?new=1', en: 'Send a request', si: 'ඉල්ලීමක් එවන්න' },
  },
  {
    id: 'bulk',
    topic: 'OTHER',
    q: { en: 'Can I get a quote for a large or regular order?', si: 'විශාල හෝ නිතිපතා ඇණවුමක් සඳහා මිල ගණනක් ලබාගත හැකිද?' },
    a: {
      en: 'Yes. Send a support request with the products, quantities and how often you need them, and our team will reply with a quote. Volume prices already shown on products apply automatically in your cart.',
      si: 'ඔව්. නිෂ්පාදන, ප්‍රමාණ සහ ඔබට ඒවා අවශ්‍ය වාර ගණන සමඟ සහාය ඉල්ලීමක් එවන්න; අපගේ කණ්ඩායම මිල ගණනක් සමඟ පිළිතුරු දෙනු ඇත. නිෂ්පාදනවල දැනටමත් පෙන්වන තොග මිල ඔබගේ කරත්තයේ ස්වයංක්‍රීයව යෙදේ.',
    },
    link: { href: '/support/requests?new=1&topic=OTHER', en: 'Ask for a quote', si: 'මිල ගණනක් ඉල්ලන්න' },
  },
];

/** Lower-case text used to match a search across both languages. */
export function articleText(a: HelpArticle): string {
  return `${a.q.en} ${a.q.si} ${a.a.en} ${a.a.si}`.toLowerCase();
}
