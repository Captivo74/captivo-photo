// Configuration Supabase (clé publique, sans danger côté navigateur)
window.CAPTIVO = {
  SUPABASE_URL: 'https://pieyxpbfjjpshzyevdxu.supabase.co',
  SUPABASE_KEY: 'sb_publishable_Dmpuq5e7RcVHxg_A7T5p6w_gdetzdd4',
  STYLES: ['Portrait', 'Couple', 'Grossesse', 'Nouveau-né', 'Familles', 'Animaux', 'Sport', 'Paysages'],
  PRICES: { 'Portrait': 20, 'Couple': 40, 'Grossesse': 50, 'Nouveau-né': 50, 'Familles': 40, 'Sport': 30 },
  DESC: {
    'Portrait': 'Un portrait naturel, en extérieur ou chez vous.',
    'Couple': 'Une séance à deux, complice et sans pose figée.',
    'Grossesse': "Un souvenir tout en douceur de l'attente de bébé.",
    'Nouveau-né': 'Les premiers jours de bébé, chez vous, au calme.',
    'Familles': 'Petits et grands réunis, dans la bonne humeur.',
    'Sport': 'Votre match, votre course ou votre entraînement en action.'
  },
  EMAIL: 'captivo.contact@gmail.com'
};
window.sb = window.supabase.createClient(window.CAPTIVO.SUPABASE_URL, window.CAPTIVO.SUPABASE_KEY);
