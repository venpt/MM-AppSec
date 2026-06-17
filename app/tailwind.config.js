import daisyui from 'daisyui';

export default {
  content: [
    "./views/**/*.ejs",
    "./public/**/*.js",
  ],
  safelist: [
    'bg-primary',
    'text-primary-content',
  ],
  theme: {
    extend: {},
  },
  plugins: [daisyui],
  daisyui: {
    themes: ["lemonade", "dim"],
  },
};
