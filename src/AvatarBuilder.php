<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Component\Serialization\Json;
use Drupal\Component\Utility\Html;
use Drupal\Component\Utility\UrlHelper;
use Drupal\Core\Asset\AssetQueryStringInterface;
use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Extension\ExtensionPathResolver;
use Drupal\Core\Extension\ModuleHandlerInterface;
use Drupal\Core\File\FileUrlGeneratorInterface;
use Drupal\Core\Security\TrustedCallbackInterface;
use Drupal\Core\Session\AccountProxyInterface;
use Drupal\Core\StringTranslation\StringTranslationTrait;
use Drupal\Core\Url;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Builds the render array that shows an avatar on a page.
 */
class AvatarBuilder implements TrustedCallbackInterface {

  use StringTranslationTrait;

  /**
   * The three.js release the stage is written for.
   */
  public const THREE_VERSION = '0.185.1';

  /**
   * The @pixiv/three-vrm release the stage is written for.
   */
  public const THREE_VRM_VERSION = '3.5.5';

  /**
   * The MapLibre GL JS version the CDN serves the 3D map from.
   */
  public const MAPLIBRE_VERSION = '4.7.1';

  /**
   * Constructs the builder.
   */
  public function __construct(
    protected ConfigFactoryInterface $configFactory,
    protected ExtensionPathResolver $extensionPathResolver,
    protected FileUrlGeneratorInterface $fileUrlGenerator,
    protected ModuleHandlerInterface $moduleHandler,
    protected AccountProxyInterface $currentUser,
    protected AssetQueryStringInterface $assetQueryString,
    protected EntityTypeManagerInterface $entityTypeManager,
    protected AvatarMine $mine,
    #[Autowire(param: 'app.root')]
    protected string $appRoot,
  ) {}

  /**
   * Builds an avatar.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar.
   * @param array $options
   *   "height": the stage height in pixels (default 420); "full": TRUE on the
   *   avatar's own page; "mine": "lazy" to send the person's own copy of the
   *   avatar in a part of its own, built for each person (a placeholder, which
   *   BigPipe streams), so the rest stays cached for everyone with the same
   *   permissions and the import map stays in the page's head.
   */
  public function build(AvatarInterface $avatar, array $options = []): array {
    $cache = new CacheableMetadata();
    $cache->addCacheableDependency($avatar);
    $cache->addCacheableDependency($this->configFactory->get('avatar.settings'));
    $cache->addCacheContexts(['user.permissions']);

    $abilities = $avatar->getAbilities();
    $abilities['canUseCameras'] = $abilities['cameras'] > 0 && $this->currentUser->hasPermission('use avatar cameras');
    if (!$abilities['canUseCameras']) {
      $abilities['cameras'] = 0;
    }

    $talk_url = Url::fromRoute('avatar.talk', ['avatar' => $avatar->id()])->toString(TRUE);
    $token_url = Url::fromRoute('system.csrftoken')->toString(TRUE);
    $cache->addCacheableDependency($talk_url)->addCacheableDependency($token_url);

    $module_path = $this->extensionPathResolver->getPath('module', 'avatar');
    $query = '?' . $this->assetQueryString->get();
    $base = base_path() . $module_path;
    $id = $avatar->id();
    $element_id = Html::getUniqueId('avatar-' . $id);
    $lazy_mine = ($options['mine'] ?? '') === 'lazy';

    $build = [
      '#theme' => 'avatar',
      '#avatar_id' => $id,
      '#label' => $avatar->label(),
      '#height' => max(200, min(1200, (int) ($options['height'] ?? 420))),
      '#full' => !empty($options['full']),
      '#abilities' => $abilities,
      '#fallback_image' => $this->pictureUrl($avatar, $base),
      '#element_id' => $element_id,
      '#attributes' => [
        'id' => $element_id,
        'class' => ['avatar', !empty($options['full']) ? 'avatar--full' : 'avatar--block'],
        'data-avatar-id' => $id,
      ],
      '#attached' => [
        'library' => ['avatar/avatar'],
        'drupalSettings' => [
          'avatar' => [
            'avatars' => [
              $id => [
                'id' => $id,
                'label' => $avatar->label(),
                'greeting' => $avatar->getGreeting(),
                'model' => $this->modelUrl($avatar, $base),
                'picture' => $this->pictureUrl($avatar, $base),
                'icon' => $this->pictureUrl($avatar, $base, TRUE),
                'voice' => $avatar->getVoice(),
                'look' => $avatar->getLook(),
                'characters' => $this->characters($avatar, $base),
                'abilities' => $abilities,
                'talkUrl' => $talk_url->getGeneratedUrl(),
                'tokenUrl' => $token_url->getGeneratedUrl(),
                'stage' => $base . '/js/avatar-stage.js' . $query,
              ] + ($lazy_mine ? [] : $this->mineSettings($avatar, $cache)) + $this->mapSettings($abilities),
            ],
            // The site's own moves, which every avatar on the page can make.
            'moves' => $this->moves($cache),
          ],
        ],
      ],
    ];
    // The person's own copy: in a placeholder of its own, for each person.
    if ($lazy_mine && $this->currentUser->isAuthenticated() && $this->currentUser->hasPermission('have own avatar')) {
      $build['#mine'] = [
        '#lazy_builder' => ['avatar.builder:mineElement', [$id]],
        '#create_placeholder' => TRUE,
      ];
    }
    $this->attachImportMap($build);
    $cache->applyTo($build);
    return $build;
  }

  /**
   * {@inheritdoc}
   */
  public static function trustedCallbacks(): array {
    return ['mineElement'];
  }

  /**
   * Lazy builder: the person's own copy of an avatar, as drupalSettings.
   *
   * @param string $avatar_id
   *   The avatar.
   *
   * @return array
   *   An empty element that carries the settings, cached per person.
   */
  public function mineElement(string $avatar_id): array {
    $build = ['#markup' => ''];
    $cache = new CacheableMetadata();
    $avatar = $this->entityTypeManager->getStorage('avatar')->load($avatar_id);
    if ($avatar instanceof AvatarInterface) {
      $cache->addCacheableDependency($avatar);
      $settings = $this->mineSettings($avatar, $cache);
      if ($settings) {
        $build['#attached']['drupalSettings']['avatar']['avatars'][$avatar_id] = $settings;
      }
    }
    $cache->addCacheContexts(['user']);
    $cache->applyTo($build);
    return $build;
  }

  /**
   * Where the browser loads the 3D map from, for an avatar that shows cities.
   *
   * A copy in /libraries/maplibre-gl (its dist folder) is used when there,
   * the jsDelivr CDN otherwise, as for three.js. It loads only when a city is
   * first shown.
   *
   * @return array
   *   "map": the script, its stylesheet and the map style; or nothing.
   */
  protected function mapSettings(array $abilities): array {
    if (empty($abilities['cities'])) {
      return [];
    }
    $local = is_file($this->appRoot . '/libraries/maplibre-gl/dist/maplibre-gl.js');
    $base = $local ? base_path() . 'libraries/maplibre-gl/dist/' : 'https://cdn.jsdelivr.net/npm/maplibre-gl@' . self::MAPLIBRE_VERSION . '/dist/';
    return [
      'map' => [
        'js' => $base . 'maplibre-gl.js',
        'css' => $base . 'maplibre-gl.css',
        'style' => 'https://tiles.openfreemap.org/styles/liberty',
      ],
    ];
  }

  /**
   * The person's own copy of an avatar, when they may have one.
   *
   * @return array
   *   "mine" (their look, or NULL) and "mineUrl", or nothing.
   */
  protected function mineSettings(AvatarInterface $avatar, CacheableMetadata $cache): array {
    if (!$this->currentUser->isAuthenticated() || !$this->currentUser->hasPermission('have own avatar')) {
      return [];
    }
    $cache->addCacheContexts(['user']);
    // A change to their look, on any device, shows on the next page.
    $cache->addCacheTags([AvatarMine::cacheTag((int) $this->currentUser->id())]);
    $url = Url::fromRoute('avatar.mine', ['avatar' => $avatar->id()])->toString(TRUE);
    $cache->addCacheableDependency($url);
    return [
      'mine' => $this->mine->get($avatar, (int) $this->currentUser->id()),
      'mineUrl' => $url->getGeneratedUrl(),
    ];
  }

  /**
   * Returns the site's own moves as the stage takes them, by machine name.
   *
   * @param \Drupal\Core\Cache\CacheableMetadata|null $cache
   *   Collects the cache tags of the moves.
   *
   * @return array
   *   Each move: duration and keyframes.
   */
  public function moves(?CacheableMetadata $cache = NULL): array {
    $cache?->addCacheTags(['config:avatar_move_list']);
    $moves = [];
    $storage = $this->entityTypeManager->getStorage('avatar_move');
    foreach ($storage->loadByProperties(['status' => TRUE]) as $move) {
      /** @var \Drupal\avatar\Entity\AvatarMoveInterface $move */
      $moves[$move->id()] = $move->toStage();
    }
    ksort($moves);
    return $moves;
  }

  /**
   * Returns the address of the stage script, for pages that draw an avatar.
   */
  public function stageUrl(): string {
    return base_path() . $this->extensionPathResolver->getPath('module', 'avatar') . '/js/avatar-stage.js?' . $this->assetQueryString->get();
  }

  /**
   * Returns the address of an avatar's model.
   */
  public function modelAddress(AvatarInterface $avatar): string {
    return $this->modelUrl($avatar, base_path() . $this->extensionPathResolver->getPath('module', 'avatar'));
  }

  /**
   * Returns where the browser loads three.js and three-vrm from.
   *
   * "auto" uses copies in /libraries when both are there and the CDN
   * otherwise; "local" and "cdn" choose one. Only whole files are mapped:
   * Canvas preloads every address of the import map.
   *
   * @return array<string, string>
   *   The import map's "imports".
   */
  public function importMap(): array {
    $mode = (string) ($this->configFactory->get('avatar.settings')->get('libraries') ?: 'auto');
    $local = is_file($this->appRoot . '/libraries/three/build/three.module.min.js')
      && is_file($this->appRoot . '/libraries/three-vrm/lib/three-vrm.module.min.js');
    if ($mode === 'local' || ($mode === 'auto' && $local)) {
      $libraries = base_path() . 'libraries/';
      return [
        'three' => $libraries . 'three/build/three.module.min.js',
        'three/addons/loaders/GLTFLoader.js' => $libraries . 'three/examples/jsm/loaders/GLTFLoader.js',
        '@pixiv/three-vrm' => $libraries . 'three-vrm/lib/three-vrm.module.min.js',
      ];
    }
    $cdn = 'https://cdn.jsdelivr.net/npm/';
    return [
      'three' => $cdn . 'three@' . self::THREE_VERSION . '/build/three.module.min.js',
      'three/addons/loaders/GLTFLoader.js' => $cdn . 'three@' . self::THREE_VERSION . '/examples/jsm/loaders/GLTFLoader.js',
      '@pixiv/three-vrm' => $cdn . '@pixiv/three-vrm@' . self::THREE_VRM_VERSION . '/lib/three-vrm.module.min.js',
    ];
  }

  /**
   * Adds the import map to a render array, through Canvas when it is there.
   *
   * Canvas keeps one import map per page and merges what modules attach
   * under "import_maps"; without Canvas the avatar writes its own. An import
   * map belongs in the page's head: attach it to the page (for example in
   * hook_page_attachments()) when the avatar is drawn inside something
   * BigPipe streams later, such as a personalized block.
   */
  public function attachImportMap(array &$build): void {
    $imports = $this->importMap();
    if ($this->moduleHandler->moduleExists('canvas')) {
      foreach ($imports as $specifier => $url) {
        $build['#attached']['import_maps']['imports'][$specifier] = $url;
      }
      return;
    }
    $build['#attached']['html_head'][] = [
      [
        '#type' => 'html_tag',
        '#tag' => 'script',
        '#attributes' => ['type' => 'importmap'],
        '#value' => Json::encode(['imports' => $imports]),
      ],
      'avatar_import_map',
    ];
  }

  /**
   * Returns the address of the avatar's picture.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar.
   * @param string|null $base
   *   The module's base path, when the caller has it.
   * @param bool $small
   *   TRUE for a small spot (a button, a chat header): the face of an avatar
   *   that comes with the module instead of all of it. Other pictures are
   *   the same either way.
   *
   * @return string
   *   The address.
   */
  public function pictureUrl(AvatarInterface $avatar, ?string $base = NULL, bool $small = FALSE): string {
    $picture = $avatar->getPicture();
    if (isset(AvatarInterface::CHARACTERS[$picture])) {
      $base ??= base_path() . $this->extensionPathResolver->getPath('module', 'avatar');
      return $base . '/images/' . $picture . ($small ? '-face.png' : '.png');
    }
    if ($module = $this->characterModule($picture)) {
      [, $name] = explode(':', $picture, 2);
      return base_path() . $this->extensionPathResolver->getPath('module', $module) . '/images/' . $name . ($small ? '-face.png' : '.png');
    }
    if (str_contains($picture, '://') && !UrlHelper::isExternal($picture)) {
      return $this->fileUrlGenerator->generateString($picture);
    }
    return $picture;
  }

  /**
   * The characters a person may pick for an avatar: its own first.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar.
   * @param string $base
   *   The module's base path.
   *
   * @return array
   *   Each with its keyword, name, model, picture and small picture.
   */
  protected function characters(AvatarInterface $avatar, string $base): array {
    $list = [];
    foreach ([$avatar->getModel(), ...$avatar->getLook()['characters']] as $i => $keyword) {
      $one = clone $avatar;
      if ($i > 0) {
        $one->set('model', $keyword);
        $one->set('picture', $keyword);
      }
      $list[] = [
        'id' => $keyword,
        'label' => (string) ($this->availableCharacters()[$keyword] ?? $keyword),
        'model' => $this->modelUrl($one, $base),
        'picture' => $this->pictureUrl($one, $base),
        'icon' => $this->pictureUrl($one, $base, TRUE),
      ];
    }
    return $list;
  }

  /**
   * Returns the URL of the avatar's model.
   */
  protected function modelUrl(AvatarInterface $avatar, string $base): string {
    $model = $avatar->getModel();
    if (isset(AvatarInterface::CHARACTERS[$model])) {
      return $base . '/models/' . $model . '.vrm';
    }
    if ($module = $this->characterModule($model)) {
      [, $name] = explode(':', $model, 2);
      return base_path() . $this->extensionPathResolver->getPath('module', $module) . '/models/' . $name . '.vrm';
    }
    if (str_contains($model, '://') && !UrlHelper::isExternal($model)) {
      return $this->fileUrlGenerator->generateString($model);
    }
    return $model;
  }

  /**
   * The characters an avatar may use: the module's own and other modules'.
   *
   * @return array<string, string>
   *   Names by keyword; another module's as "<module>:<name>".
   */
  public function availableCharacters(): array {
    $list = AvatarInterface::CHARACTERS;
    foreach (array_keys($this->moduleHandler->getModuleList()) as $module) {
      if ($module === 'avatar') {
        continue;
      }
      $dir = $this->extensionPathResolver->getPath('module', $module) . '/models';
      $names = array_map(fn ($file) => basename($file, '.vrm'), is_dir($dir) ? (glob($dir . '/*.vrm') ?: []) : []);
      foreach ($names as $name) {
        if (!preg_match('/^[a-z0-9_-]+$/', $name)) {
          continue;
        }
        // "drop_test" and "drop_test_girl" read "Test (male)" and "Test
        // (female)"; any other model keeps its own name.
        $base = preg_replace('/_girl$/', '', $name);
        $pair = $base !== $name || in_array($name . '_girl', $names, TRUE);
        $words = ucfirst(str_replace(['_', '-'], ' ', $pair ? preg_replace('/^drop_/', '', $base) : $name));
        $list[$module . ':' . $name] = $pair ? ($base !== $name ? $this->t('@name (female)', ['@name' => $words]) : $this->t('@name (male)', ['@name' => $words])) : $words;
      }
    }
    return $list;
  }

  /**
   * Returns the module of a character another module ships, or NULL.
   *
   * A model or picture of the form "<module>:<name>" is that module's
   * models/<name>.vrm, images/<name>.png and images/<name>-face.png.
   *
   * @param string $value
   *   The model or picture setting.
   */
  public function characterModule(string $value): ?string {
    if (!preg_match('/^([a-z_][a-z0-9_]*):([a-z0-9_-]+)$/', $value, $match)) {
      return NULL;
    }
    return $this->moduleHandler->moduleExists($match[1]) ? $match[1] : NULL;
  }

}
