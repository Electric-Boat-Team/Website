// Runs only for paths with no file in dist/. "/404" is how the assets binding serves dist/404.html.
export default {
  async fetch(request, env) {
    const page = await env.ASSETS.fetch(new URL("/404", request.url));
    return new Response(page.body, {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
};
