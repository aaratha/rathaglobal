<script setup lang="ts">
import { RouterLink } from 'vue-router'

// The recording, on Microsoft Stream (SharePoint): the src of the "Embed"
// code from the video's Share menu. Signed-out visitors can play it only
// while the file has an "Anyone" link in Microsoft 365.
const VIDEO_SRC =
  'https://rathaglobal-my.sharepoint.com/personal/dratha_rathaglobal_com/_layouts/15/embed.aspx?UniqueId=573efce4-9b58-40f7-8a7d-4c6f978451f5&embed=%7B%22ust%22%3Atrue%2C%22hv%22%3A%22CopyEmbedCode%22%7D&referrer=StreamWebApp&referrerScenario=EmbedDialog.Create'
</script>

<template>
  <main class="page-content">
    <section class="row row-narrow page-head" aria-labelledby="recording-title">
      <div class="row-inner">
        <div>
          <p class="eyebrow">Launch Event &middot; December 16, 2026</p>
          <h1 id="recording-title">Watch the Launch Event</h1>
          <p class="lede">
            The recording of the launch of the Global Remittances Report,
            <em>Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and
            Rising</em>.
          </p>

          <iframe
            :src="VIDEO_SRC"
            class="recording-frame"
            title="Recording of the Global Remittances Report launch event, December 16, 2026"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen
          />
          <p class="recording-links">
            <RouterLink to="/publications#open-access" class="text-link">Get the report</RouterLink>
            <RouterLink to="/notes/remittances-hit-record-highs-2026" class="text-link"
              >Read the news release</RouterLink
            >
          </p>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.recording-frame {
  display: block;
  width: 100%;
  margin-top: 2.25rem;
  aspect-ratio: 16 / 9;
  border: 0;
  /* Holds the player's place while it loads. */
  background: var(--band-1);
}

.recording-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 2rem;
  margin: 1.75rem 0 0;
}
</style>
