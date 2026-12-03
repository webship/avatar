<?php

declare(strict_types=1);

namespace Drupal\Tests\avatar\Kernel;

use Drupal\avatar\AvatarCities;
use Drupal\avatar\AvatarMine;
use Drupal\avatar\AvatarReply;
use Drupal\avatar\AvatarScreen;
use Drupal\avatar\AvatarTurn;
use Drupal\avatar\Controller\AvatarController;
use Drupal\avatar\Entity\Avatar;
use Drupal\avatar\Entity\AvatarInterface;
use Drupal\block\Entity\Block;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\KernelTests\KernelTestBase;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests avatars, their scripted mind, the people they know and memories.
 */
#[Group('avatar')]
#[RunTestsInSeparateProcesses]
final class AvatarTest extends KernelTestBase {

  use UserCreationTrait;

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    'system',
    'user',
    'node',
    'field',
    'text',
    'options',
    'datetime',
    'filter',
    'avatar',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installEntitySchema('avatar_memory');
    $this->installSchema('node', ['node_access']);
    $this->installConfig(['system', 'node', 'filter', 'avatar']);
    NodeType::create(['type' => 'person', 'name' => 'Person'])->save();
    $this->setUpCurrentUser([], ['access content', 'create person content']);
    FieldStorageConfig::create([
      'field_name' => 'field_relation',
      'entity_type' => 'node',
      'type' => 'list_string',
      'settings' => ['allowed_values' => ['mother' => 'Mother', 'son' => 'Son']],
    ])->save();
    FieldConfig::create(['field_name' => 'field_relation', 'entity_type' => 'node', 'bundle' => 'person'])->save();
    FieldStorageConfig::create([
      'field_name' => 'field_birth_date',
      'entity_type' => 'node',
      'type' => 'datetime',
      'settings' => ['datetime_type' => 'date'],
    ])->save();
    FieldConfig::create(['field_name' => 'field_birth_date', 'entity_type' => 'node', 'bundle' => 'person'])->save();
    FieldStorageConfig::create([
      'field_name' => 'field_about',
      'entity_type' => 'node',
      'type' => 'text_long',
    ])->save();
    FieldConfig::create(['field_name' => 'field_about', 'entity_type' => 'node', 'bundle' => 'person'])->save();
  }

  /**
   * Deleting a content type the avatar uses leaves the avatar in place.
   */
  public function testContentTypeRemoval(): void {
    NodeType::create(['type' => 'homework', 'name' => 'Homework'])->save();
    $avatar = Avatar::load('druplicon');
    $avatar->setPeopleSettings(['bundles' => ['person']]);
    $avatar->setKnowledge(['bundles' => ['homework', 'person']]);
    $avatar->save();
    $this->assertContains('node.type.homework', $avatar->getDependencies()['config']);

    NodeType::load('homework')->delete();

    $avatar = Avatar::load('druplicon');
    $this->assertNotNull($avatar, 'The avatar is still there.');
    $this->assertSame(['person'], $avatar->getKnowledgeSettings()['bundles']);
    $this->assertSame(['person'], $avatar->getPeopleSettings()['bundles']);
    $this->assertNotContains('node.type.homework', $avatar->getDependencies()['config'] ?? []);
  }

  /**
   * What avatars remember from a person follows their account.
   */
  public function testAccountCancelAndDelete(): void {
    $this->installSchema('user', ['users_data']);
    $person = Node::create(['type' => 'person', 'title' => 'Mia']);
    $person->save();
    $storage = $this->container->get('entity_type.manager')->getStorage('avatar_memory');
    $memory = function ($account, string $note) use ($storage, $person) {
      $memory = $storage->create([
        'avatar' => 'druplicon',
        'subject' => $person->id(),
        'note' => $note,
        'source' => 'person',
        'status' => TRUE,
        'uid' => $account->id(),
      ]);
      $memory->save();
      return $memory->id();
    };

    // Blocked, with what they added unpublished.
    $blocked = $this->createUser();
    $id = $memory($blocked, 'Mia likes the planets.');
    $this->container->get('module_handler')->invokeAll('user_cancel', [[], $blocked, 'user_cancel_block_unpublish']);
    $this->assertFalse($storage->loadUnchanged($id)->isPublished());
    $this->assertSame((int) $blocked->id(), (int) $storage->loadUnchanged($id)->getOwnerId());

    // Given to Anonymous.
    $reassigned = $this->createUser();
    $id = $memory($reassigned, 'Mia plays the piano.');
    $this->container->get('module_handler')->invokeAll('user_cancel', [[], $reassigned, 'user_cancel_reassign']);
    $reassigned->delete();
    $this->assertNotNull($storage->loadUnchanged($id));
    $this->assertSame(0, (int) $storage->loadUnchanged($id)->getOwnerId());

    // Deleted with the account.
    $deleted = $this->createUser();
    $id = $memory($deleted, 'Mia has a cat.');
    $deleted->delete();
    $this->assertNull($storage->loadUnchanged($id));
  }

  /**
   * A person's own copy comes in a placeholder; the rest is the same for all.
   */
  public function testOwnCopyIsLazy(): void {
    $this->installSchema('user', ['users_data']);
    $this->setUpCurrentUser([], ['access content', 'talk to avatars', 'have own avatar']);
    $builder = $this->container->get('avatar.builder');
    $avatar = Avatar::load('druplicon');

    // Inline, as other modules still ask for it: in the avatar's settings.
    $inline = $builder->build($avatar);
    $this->assertArrayHasKey('mineUrl', $inline['#attached']['drupalSettings']['avatar']['avatars']['druplicon']);
    $this->assertContains('user', $inline['#cache']['contexts']);

    // Lazy: the avatar is cached per permissions, its own copy per person.
    $lazy = $builder->build($avatar, ['mine' => 'lazy']);
    $this->assertArrayNotHasKey('mineUrl', $lazy['#attached']['drupalSettings']['avatar']['avatars']['druplicon']);
    $this->assertNotContains('user', $lazy['#cache']['contexts']);
    $this->assertSame(['avatar.builder:mineElement', ['druplicon']], $lazy['#mine']['#lazy_builder']);
    $this->assertTrue($lazy['#mine']['#create_placeholder']);

    $mine = $builder->mineElement('druplicon');
    $this->assertArrayHasKey('mineUrl', $mine['#attached']['drupalSettings']['avatar']['avatars']['druplicon']);
    $this->assertContains('user', $mine['#cache']['contexts']);
    $this->assertArrayNotHasKey('import_maps', $mine['#attached']);
    $this->assertArrayNotHasKey('html_head', $mine['#attached']);

    // Without the permission there is no placeholder at all.
    $this->setUpCurrentUser([], ['access content', 'talk to avatars']);
    $this->assertArrayNotHasKey('#mine', $builder->build($avatar, ['mine' => 'lazy']));
  }

  /**
   * The Druplicon comes with safe defaults, and recipes can change them.
   */
  public function testDefaultsAndActionMethods(): void {
    $avatar = Avatar::load('druplicon');
    $this->assertNotNull($avatar);
    $abilities = $avatar->getAbilities();
    $this->assertFalse($abilities['microphone']);
    $this->assertSame(0, $abilities['cameras']);
    $this->assertSame('scripted', $avatar->getMindId());

    // Keep listening is part of the microphone; unknown keys are dropped.
    $avatar->setAbilities(['hands_free' => TRUE, 'cameras' => 9, 'flying' => TRUE]);
    $abilities = $avatar->getAbilities();
    $this->assertFalse($abilities['hands_free']);
    $this->assertSame(4, $abilities['cameras']);
    $this->assertArrayNotHasKey('flying', $abilities);

    // Hold Space to talk is off until a site builder turns it on.
    $this->assertFalse(AvatarInterface::DEFAULT_ABILITIES['space_to_talk']);
    $avatar->setAbilities(['microphone' => TRUE, 'hands_free' => FALSE]);
    $this->assertFalse($avatar->getAbilities()['space_to_talk']);
    $avatar->setAbilities(['microphone' => FALSE]);

    // Listening for its name and the Space bar are part of the microphone too,
    // and the pause stays between 0.4 and 5 seconds.
    $avatar->setAbilities([
      'wake_word' => TRUE,
      'space_to_talk' => TRUE,
      'pause_ms' => 60000,
      'wake_names' => ' Drop, Drupal drop ',
    ]);
    $abilities = $avatar->getAbilities();
    $this->assertFalse($abilities['wake_word']);
    $this->assertFalse($abilities['space_to_talk']);
    $this->assertSame(5000, $abilities['pause_ms']);
    $this->assertSame('Drop, Drupal drop', $abilities['wake_names']);
    $avatar->setAbilities(['microphone' => TRUE, 'pause_ms' => 10]);
    $abilities = $avatar->getAbilities();
    $this->assertTrue($abilities['wake_word']);
    $this->assertTrue($abilities['space_to_talk']);
    $this->assertSame(400, $abilities['pause_ms']);
    $avatar->setAbilities(['microphone' => FALSE, 'wake_word' => FALSE, 'pause_ms' => 1200]);

    \Drupal::service('plugin.manager.config_action')->applyAction(
      'entity_method:avatar.avatar:setAbilities',
      'avatar.avatar.druplicon',
      ['microphone' => TRUE, 'cameras' => 2],
    );
    $avatar = Avatar::load('druplicon');
    $this->assertTrue($avatar->getAbility('microphone'));
    $this->assertSame(2, $avatar->getAbility('cameras'));
  }

  /**
   * The Druplicon has its picture, and an avatar can have its own.
   */
  public function testPicture(): void {
    $builder = \Drupal::service('avatar.builder');
    $avatar = Avatar::load('druplicon');
    $this->assertSame('druplicon', $avatar->getPicture());
    $module = \Drupal::service('extension.list.module')->getPath('avatar');
    $this->assertStringEndsWith($module . '/images/druplicon.png', $builder->pictureUrl($avatar));
    $this->assertStringEndsWith($module . '/images/druplicon-face.png', $builder->pictureUrl($avatar, NULL, TRUE));
    $this->assertFileExists($module . '/images/druplicon.png');
    $this->assertFileExists($module . '/images/druplicon-face.png');

    // A file of the site, or an image on another site; small or not, the same.
    $avatar->set('picture', 'public://avatars/guide.png');
    $this->assertStringEndsWith('/files/avatars/guide.png', $builder->pictureUrl($avatar));
    $this->assertSame($builder->pictureUrl($avatar), $builder->pictureUrl($avatar, NULL, TRUE));
    $avatar->set('picture', 'https://example.com/guide.webp');
    $this->assertSame('https://example.com/guide.webp', $builder->pictureUrl($avatar, NULL, TRUE));

    // An empty picture is the Druplicon again.
    $avatar->set('picture', '');
    $this->assertSame('druplicon', $avatar->getPicture());
  }

  /**
   * A camera still or a drawing is a picture of at most 4096 pixels a side.
   */
  public function testImageSize(): void {
    $controller = \Drupal::classResolver()->getInstanceFromDefinition(AvatarController::class);
    $decode = new \ReflectionMethod($controller, 'decodeImage');
    // Only the header of a PNG: its width and height are all that is read.
    $png = function (int $width, int $height): string {
      $header = 'IHDR' . pack('NN', $width, $height) . "\x08\x02\x00\x00\x00";
      $bytes = "\x89PNG\r\n\x1a\n" . pack('N', 13) . $header . pack('N', crc32($header));
      return 'data:image/png;base64,' . base64_encode($bytes);
    };
    $this->assertSame('image/png', $decode->invoke($controller, $png(640, 480))['mime']);
    $this->assertSame('image/png', $decode->invoke($controller, $png(4096, 4096))['mime']);
    $this->assertNull($decode->invoke($controller, $png(4097, 10)), 'Too wide.');
    $this->assertNull($decode->invoke($controller, $png(10, 30000)), 'Too tall.');
    $text = 'data:image/png;base64,' . base64_encode('not a picture');
    $this->assertNull($decode->invoke($controller, $text), 'Not a picture.');
  }

  /**
   * The Druplicon is the avatar installed; the Pink Druplicon is an option.
   */
  public function testCharacters(): void {
    $builder = \Drupal::service('avatar.builder');
    $module = \Drupal::service('extension.list.module')->getPath('avatar');
    $this->assertSame(['druplicon', 'drop_pink'], array_keys(AvatarInterface::CHARACTERS));
    foreach (array_keys(AvatarInterface::CHARACTERS) as $keyword) {
      $this->assertFileExists("$module/models/$keyword.vrm");
      $this->assertFileExists("$module/images/$keyword.png");
      $this->assertFileExists("$module/images/$keyword-face.png");
    }
    // Every retired character has a place taker that comes with the module.
    foreach (AvatarInterface::RETIRED as $old => $new) {
      $this->assertArrayHasKey($new, AvatarInterface::CHARACTERS, "$old is followed by $new.");
      $this->assertFileDoesNotExist("$module/models/$old.vrm");
    }
    $this->assertSame(['druplicon'], array_keys(Avatar::loadMultiple()), 'Only the Druplicon is installed.');
    $avatar = Avatar::load('druplicon');
    $avatar->set('model', 'drop_pink');
    $avatar->set('picture', 'drop_pink');
    $this->assertSame('drop_pink', $avatar->getModel());
    $this->assertStringEndsWith("$module/images/drop_pink.png", $builder->pictureUrl($avatar));
    $this->assertStringEndsWith("$module/images/drop_pink-face.png", $builder->pictureUrl($avatar, NULL, TRUE));
    $settings = $builder->build($avatar)['#attached']['drupalSettings']['avatar']['avatars']['druplicon'];
    $this->assertStringEndsWith('/models/drop_pink.vrm', $settings['model']);

    // A character another module ships: module:name, wherever it is installed.
    $avatar->set('model', 'avatar:druplicon');
    $avatar->set('picture', 'avatar:druplicon');
    $this->assertSame('avatar', $builder->characterModule('avatar:druplicon'));
    $this->assertNull($builder->characterModule('no_such_module:drop_friend'));
    $this->assertNull($builder->characterModule('https://example.com/a.vrm'));
    $this->assertStringEndsWith("$module/images/druplicon-face.png", $builder->pictureUrl($avatar, NULL, TRUE));
    $settings = $builder->build($avatar)['#attached']['drupalSettings']['avatar']['avatars']['druplicon'];
    $this->assertStringEndsWith("$module/models/druplicon.vrm", $settings['model']);

    // Another avatar may use one of them.
    $druplicon = Avatar::load('druplicon');
    $druplicon->set('model', 'druplicon');
    $druplicon->set('model', 'drop_pink');
    $druplicon->set('picture', 'drop_pink');
    $this->assertStringEndsWith("$module/images/drop_pink-face.png", $builder->pictureUrl($druplicon, NULL, TRUE));
  }

  /**
   * The updates move avatars from retired characters to the two Druplicons.
   */
  public function testRetiredCharacters(): void {
    require_once \Drupal::service('extension.list.module')->getPath('avatar') . '/avatar.post_update.php';
    Avatar::create([
      'id' => 'old_professor',
      'label' => 'Old professor',
      'model' => 'explainer',
      'picture' => 'avatar:sage',
    ])->save();
    Avatar::create(['id' => 'old_coach', 'label' => 'Old coach', 'model' => 'drop_club', 'picture' => 'coach'])->save();
    Avatar::create(['id' => 'old_lulu', 'label' => 'Old Lulu', 'model' => 'lulu_clinic', 'picture' => 'drop_girl'])->save();
    Avatar::create(['id' => 'own', 'label' => 'Own', 'model' => 'https://example.com/own.vrm', 'picture' => 'druplicon'])->save();
    avatar_post_update_two_druplicons();
    $professor = Avatar::load('old_professor');
    $this->assertSame('druplicon', $professor->getModel());
    $this->assertSame('druplicon', $professor->get('picture'));
    $this->assertSame('druplicon', Avatar::load('old_coach')->getModel());
    $this->assertSame('drop_pink', Avatar::load('old_lulu')->getModel());
    $this->assertSame('drop_pink', Avatar::load('old_lulu')->get('picture'));
    $this->assertSame('https://example.com/own.vrm', Avatar::load('own')->getModel());

    // A retired character, from a recipe or an old export, is drawn as the
    // one in its place before the updates run.
    $old = Avatar::create(['id' => 'old_export', 'label' => 'Old export', 'model' => 'lulu', 'picture' => 'drop_club']);
    $this->assertSame('drop_pink', $old->getModel());
    $this->assertSame('druplicon', $old->getPicture());
  }

  /**
   * Board lines leave what the avatar says and reach the page when allowed.
   */
  public function testBoard(): void {
    $screen = \Drupal::service('avatar.screen');
    $avatar = Avatar::load('druplicon');
    $text = "Here are the steps.\nBOARD: 1. Open the page\nBOARD: <b>2.</b> Press Start\nThat is all.";
    $reply = $screen->apply($avatar, new AvatarReply($text, 'nod'));
    $this->assertSame("Here are the steps.\nThat is all.", $reply->text);
    $this->assertSame('nod', $reply->gesture);
    $this->assertArrayNotHasKey('screen', $reply->actions, 'No board without the ability.');
    $abilities = $avatar->getAbilities();
    $abilities['board'] = TRUE;
    $avatar->set('abilities', $abilities);
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame(['1. Open the page', '2. Press Start'], $reply->actions['screen']['board']);
    $many = implode("\n", array_map(fn ($i) => "BOARD: line $i " . str_repeat('x', 300), range(1, 20)));
    $reply = $screen->apply($avatar, new AvatarReply($many));
    $this->assertCount(AvatarScreen::MAX_BOARD_LINES, $reply->actions['screen']['board']);
    $this->assertSame(AvatarScreen::MAX_BOARD_LINE, mb_strlen($reply->actions['screen']['board'][0]));
    $this->assertSame('', $reply->text);
    // On one line, as a scripted answer is written.
    $reply = $screen->apply($avatar, new AvatarReply('Here is how. BOARD: 1. Open BOARD: 2. Go'));
    $this->assertSame('Here is how.', $reply->text);
    $this->assertSame(['1. Open', '2. Go'], $reply->actions['screen']['board']);
    // A reply without board lines comes back as it was.
    $plain = new AvatarReply('Hello!', 'wave', ['camera' => 'ask']);
    $this->assertSame($plain, $screen->apply($avatar, $plain));
  }

  /**
   * Only YouTube, Vimeo and the site's own files play, when allowed.
   */
  public function testVideo(): void {
    $yt = ['kind' => 'youtube', 'src' => 'https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0'];
    foreach ([
      'https://www.youtube.com/watch?v=abcdefghijk',
      'https://youtube.com/watch?feature=share&v=abcdefghijk',
      'https://youtu.be/abcdefghijk',
      'https://www.youtube.com/shorts/abcdefghijk',
      'https://www.youtube-nocookie.com/embed/abcdefghijk',
    ] as $link) {
      $this->assertSame($yt, AvatarScreen::video($link), $link);
    }
    $this->assertSame(['kind' => 'vimeo', 'src' => 'https://player.vimeo.com/video/76979871'], AvatarScreen::video('https://vimeo.com/76979871'));
    $this->assertSame(['kind' => 'file', 'src' => '/sites/default/files/intro.mp4'], AvatarScreen::video('/sites/default/files/intro.mp4'));
    $refused = [
      'https://example.com/a.mp4',
      '//evil.example/a.mp4',
      'javascript:alert(1)',
      '/files/notes.pdf',
      'https://www.youtube.com/watch?v=short',
    ];
    foreach ($refused as $link) {
      $this->assertNull(AvatarScreen::video($link), $link);
    }
    $screen = \Drupal::service('avatar.screen');
    $avatar = Avatar::load('druplicon');
    $text = 'Watch this. VIDEO: https://youtu.be/abcdefghijk VIDEO: https://vimeo.com/76979871';
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame('Watch this.', $reply->text);
    $this->assertArrayNotHasKey('screen', $reply->actions, 'No video without the ability.');
    $abilities = $avatar->getAbilities();
    $abilities['videos'] = TRUE;
    $avatar->set('abilities', $abilities);
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame($yt, $reply->actions['screen']['video'], 'The first video plays.');
    $reply = $screen->apply($avatar, new AvatarReply('Look: VIDEO: https://example.com/a.mp4'));
    $this->assertSame('Look:', $reply->text);
    $this->assertArrayNotHasKey('screen', $reply->actions, 'Another site does not play.');
  }

  /**
   * Only the site's pages and the allowed sites open, when allowed.
   */
  public function testBrowser(): void {
    $sites = "drupal.org\nhttps://www.example.com/anything";
    $this->assertSame('/node/1', AvatarScreen::page('/node/1', ''));
    $this->assertSame('/events?week=2', AvatarScreen::page('/events?week=2', ''));
    $this->assertSame('/ar/node/1', AvatarScreen::page('/ar/node/1', ''));
    $this->assertSame('https://www.drupal.org/docs', AvatarScreen::page('https://www.drupal.org/docs', $sites));
    $this->assertSame('https://api.drupal.org/x', AvatarScreen::page('https://api.drupal.org/x', $sites), 'A subdomain of an allowed site.');
    $this->assertSame('https://example.com/a', AvatarScreen::page('https://example.com/a', $sites));
    $refused = [
      '//evil.example/x',
      '/\\evil.example',
      'http://drupal.org/insecure',
      'https://notdrupal.org/x',
      'https://evil.example/x',
      'javascript:alert(1)',
      // Pages that sign out, edit, delete or administer never open.
      '/user/logout',
      '/admin/people',
      '/ar/admin',
      '/node/1/edit',
      '/node/1/delete?destination=/',
      '/user/1/cancel',
      '/%61dmin',
    ];
    foreach ($refused as $link) {
      $this->assertNull(AvatarScreen::page($link, $sites), $link);
    }
    // A site is a host with a dot: "com" alone does not allow every .com site.
    $this->assertSame('drupal.org', AvatarScreen::site('https://www.Drupal.org/docs'));
    foreach (['com', '.com', 'https://org/', 'drupal..org', 'dru pal.org'] as $entry) {
      $this->assertNull(AvatarScreen::site($entry), $entry);
    }
    $this->assertNull(AvatarScreen::page('https://example.com/a', "com\nnet"));
    $screen = \Drupal::service('avatar.screen');
    $avatar = Avatar::load('druplicon');
    $text = 'Here it is. OPEN: /node/1 OPEN: /node/2';
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame('Here it is.', $reply->text);
    $this->assertArrayNotHasKey('screen', $reply->actions, 'No browser without the ability.');
    $abilities = $avatar->getAbilities();
    $abilities['browser'] = TRUE;
    $avatar->set('abilities', $abilities);
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame('/node/1', $reply->actions['screen']['open'], 'The first page opens.');
    $reply = $screen->apply($avatar, new AvatarReply('Look: OPEN: https://drupal.org/'));
    $this->assertArrayNotHasKey('screen', $reply->actions, 'A site that is not listed does not open.');
  }

  /**
   * Only the cities of the list fly in 3D, when allowed.
   */
  public function testCities(): void {
    $this->assertSame('Paris', AvatarCities::find('paris')['name']);
    $this->assertSame('New York', AvatarCities::find('  New   York ')['name']);
    $this->assertNull(AvatarCities::find('Atlantis'));
    $screen = \Drupal::service('avatar.screen');
    $avatar = Avatar::load('druplicon');
    $text = 'Let us fly to Paris! CITY: Paris';
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame('Let us fly to Paris!', $reply->text);
    $this->assertArrayNotHasKey('screen', $reply->actions, 'No cities without the ability.');
    $abilities = $avatar->getAbilities();
    $abilities['cities'] = TRUE;
    $avatar->set('abilities', $abilities);
    $reply = $screen->apply($avatar, new AvatarReply($text));
    $this->assertSame('Paris', $reply->actions['screen']['city']['name']);
    $this->assertEqualsWithDelta(48.8584, $reply->actions['screen']['city']['lat'], 0.0001);
    $reply = $screen->apply($avatar, new AvatarReply('Here is Rome. CITY: Rome. BOARD: The Colosseum'));
    $this->assertSame('Here is Rome.', $reply->text);
    $this->assertSame('Rome', $reply->actions['screen']['city']['name']);
    $reply = $screen->apply($avatar, new AvatarReply('Look. CITY: Atlantis'));
    $this->assertSame('Look.', $reply->text);
    $this->assertArrayNotHasKey('city', $reply->actions['screen'] ?? [], 'A city that is not listed does not fly.');
  }

  /**
   * A person's own copy of an avatar is kept on their account, cleaned.
   */
  public function testMine(): void {
    $this->installSchema('user', ['users_data']);
    $mine = \Drupal::service('avatar.mine');
    $avatar = Avatar::load('druplicon');
    $avatar->setLook(['characters' => ['drop_pink']]);
    $avatar->save();
    $look = $mine->set($avatar, 5, [
      'size' => 'huge',
      'colors' => ['Drop' => '#FF0000', 'Bad' => 'red'],
      'hidden' => ['Cap', 'Cap', ''],
      'voice' => 'Daniel',
      'character' => 'drop_pink',
      'extra' => 'dropped',
    ]);
    $this->assertSame([
      'size' => 'huge',
      'colors' => ['Drop' => '#ff0000'],
      'hidden' => ['Cap'],
      'voice' => 'Daniel',
      'character' => 'drop_pink',
    ], $look);
    $this->assertSame($look, $mine->get($avatar, 5));
    $this->assertNull($mine->get($avatar, 6), 'Nobody else has it.');
    // A character the site does not offer for this avatar is not kept.
    $this->assertArrayNotHasKey('character', $mine->clean($avatar, ['character' => 'other_module:hero']));
    // Pages showing their look are cached with a tag of theirs; a change, on
    // any device, clears it.
    $tag = AvatarMine::cacheTag(5);
    $this->assertSame('avatar_mine:5', $tag);
    $checksum = \Drupal::service('cache_tags.invalidator.checksum');
    $before = $checksum->getCurrentChecksum([$tag]);
    $mine->delete($avatar, 5);
    $this->assertNull($mine->get($avatar, 5));
    $checksum->reset();
    $this->assertNotSame($before, $checksum->getCurrentChecksum([$tag]));
  }

  /**
   * The avatar block keeps its settings in config that has a schema.
   */
  public function testBlock(): void {
    $this->enableModules(['block']);
    \Drupal::service('theme_installer')->install(['stark']);
    // Strict schema checking in kernel tests fails the save without one.
    $block = Block::create([
      'id' => 'helper',
      'theme' => 'stark',
      'region' => 'content',
      'plugin' => 'avatar',
      'settings' => ['avatar' => 'druplicon', 'height' => 360],
    ]);
    $block->save();
    $this->assertSame(360, Block::load('helper')->getPlugin()->getConfiguration()['height']);
  }

  /**
   * The module's own moves come with it: welcome, count facts, eureka, glitch.
   */
  public function testOwnMoves(): void {
    \Drupal::service('config.installer')->installOptionalConfig();
    $storage = \Drupal::entityTypeManager()->getStorage('avatar_move');
    foreach (['welcome', 'countfacts', 'eureka', 'glitch'] as $id) {
      $this->assertNotNull($storage->load($id), "The $id move comes with the module.");
    }
  }

  /**
   * The look: a size and colors by part, cleaned, set by recipes, on the page.
   */
  public function testLook(): void {
    $avatar = Avatar::load('druplicon');
    $this->assertSame(['size' => 'medium', 'colors' => [], 'characters' => []], $avatar->getLook());

    $avatar->setLook([
      'size' => 'huge',
      'colors' => ['Hair' => '#FF8FAB', 'Top' => 'red', '' => '#000000'],
    ]);
    $this->assertSame(['size' => 'huge', 'colors' => ['Hair' => '#ff8fab'], 'characters' => []], $avatar->getLook());
    $avatar->setLook(['size' => 'enormous']);
    $this->assertSame('medium', $avatar->getLook()['size']);
    $this->assertSame(['Hair' => '#ff8fab'], $avatar->getLook()['colors']);
    $avatar->save();

    // A recipe sets it with the setLook config action.
    \Drupal::service('plugin.manager.config_action')->applyAction('setLook', 'avatar.avatar.druplicon', [
      'size' => 'small',
      'colors' => ['Body' => '#0678be'],
    ]);
    $look = Avatar::load('druplicon')->getLook();
    $this->assertSame('small', $look['size']);
    $this->assertSame(['Hair' => '#ff8fab', 'Body' => '#0678be'], $look['colors']);

    // Other characters a person may pick: the module's own, or another
    // module's, never the avatar's own model, eight at most.
    $avatar = Avatar::load('druplicon');
    $avatar->setLook(['characters' => ['drop_pink', 'druplicon', 'no such one', 'other_module:hero']]);
    $this->assertSame(['drop_pink', 'other_module:hero'], $avatar->getLook()['characters']);
    $this->assertSame('Pink Druplicon', \Drupal::service('avatar.builder')->availableCharacters()['drop_pink']);
    $avatar->setLook(['characters' => ['drop_pink']]);
    $avatar->save();
    $characters = \Drupal::service('avatar.builder')->build(Avatar::load('druplicon'))['#attached']['drupalSettings']['avatar']['avatars']['druplicon']['characters'];
    $this->assertSame(['druplicon', 'drop_pink'], array_column($characters, 'id'));
    $this->assertSame('Pink Druplicon', $characters[1]['label']);
    $this->assertStringEndsWith('/models/drop_pink.vrm', $characters[1]['model']);
    $this->assertStringEndsWith('/images/drop_pink-face.png', $characters[1]['icon']);
    $look = Avatar::load('druplicon')->getLook();

    // The page gets it with the avatar's settings.
    $settings = \Drupal::service('avatar.builder')->build(Avatar::load('druplicon'))['#attached']['drupalSettings']['avatar']['avatars']['druplicon'];
    $this->assertSame($look, $settings['look']);
  }

  /**
   * The scripted mind greets, answers by keyword and says what it cannot do.
   */
  public function testScriptedMind(): void {
    $avatar = Avatar::load('druplicon');
    $mind = \Drupal::service('plugin.manager.avatar_mind')->getMind($avatar);

    $reply = $mind->respond(new AvatarTurn($avatar, ''));
    $this->assertSame($avatar->getGreeting(), $reply->text);
    $this->assertSame('wave', $reply->gesture);

    $reply = $mind->respond(new AvatarTurn($avatar, 'So, what is Drupal?'));
    $this->assertStringContainsString('open source', $reply->text);
    $this->assertSame('nod', $reply->gesture);

    $reply = $mind->respond(new AvatarTurn($avatar, 'Tell me about quantum gravity'));
    $this->assertStringContainsString('I do not know that one yet', $reply->text);

    $still = ['mime' => 'image/jpeg', 'data' => 'not used'];
    $reply = $mind->respond(new AvatarTurn($avatar, 'Look at this', [$still]));
    $this->assertStringContainsString('cannot see pictures', $reply->text);

    // A turn knows the page the person is on, for a mind that flies there.
    $page = ['title' => 'Our family', 'places' => ['Family', 'Tasks']];
    $turn = new AvatarTurn($avatar, 'Where are the tasks?', page: $page);
    $this->assertSame(['Family', 'Tasks'], $turn->page['places']);
    $this->assertSame([], (new AvatarTurn($avatar, 'Hi'))->page);
  }

  /**
   * An avatar finds and reads the content it may look up, as people see it.
   */
  public function testKnowledge(): void {
    NodeType::create(['type' => 'homework', 'name' => 'Homework'])->save();
    FieldConfig::create([
      'field_name' => 'field_about',
      'entity_type' => 'node',
      'bundle' => 'homework',
      'label' => 'What to do',
    ])->save();
    \Drupal::service('entity_display.repository')->getViewDisplay('node', 'homework')
      ->setComponent('field_about', ['type' => 'text_default', 'label' => 'inline'])
      ->save();
    $avatar = Avatar::create(['id' => 'tutor', 'label' => 'Tutor', 'mind' => 'scripted']);
    $avatar->setKnowledge(['bundles' => ['homework']])->save();
    $this->assertSame(['homework'], Avatar::load('tutor')->getKnowledgeSettings()['bundles']);
    $this->assertContains('node.type.homework', Avatar::load('tutor')->getDependencies()['config']);

    $about = static fn (string $text) => ['value' => $text, 'format' => 'plain_text'];
    $fractions = Node::create([
      'type' => 'homework',
      'title' => 'Fractions worksheet',
      'field_about' => $about('Shade one half of each shape.'),
    ]);
    $fractions->save();
    Node::create(['type' => 'homework', 'title' => 'Spelling', 'field_about' => $about('Learn ten words.')])->save();
    $draft = Node::create(['type' => 'homework', 'title' => 'Fractions test', 'status' => 0]);
    $draft->save();
    Node::create(['type' => 'person', 'title' => 'Fractions fan', 'field_about' => $about('Loves fractions.')])->save();

    /** @var \Drupal\avatar\AvatarKnowledge $knowledge */
    $knowledge = \Drupal::service('avatar.knowledge');
    // Words in the title or the text, of published content it may read.
    $found = $knowledge->search($avatar, 'fractions');
    $this->assertSame(['Fractions worksheet'], array_column($found, 'title'));
    $this->assertSame('Homework', $found[0]['type']);
    $this->assertSame(['Spelling'], array_column($knowledge->search($avatar, 'ten words'), 'title'));
    $this->assertCount(2, $knowledge->search($avatar, ''));

    // It reads an item as people see it on its page.
    $read = $knowledge->read($avatar, $fractions->id());
    $this->assertSame('Fractions worksheet', $read['title']);
    $this->assertStringContainsString('What to do: Shade one half of each shape.', $read['text']);
    $this->assertNull($knowledge->read($avatar, $draft->id()));

    // An avatar without knowledge finds nothing.
    $this->assertSame([], $knowledge->search(Avatar::load('druplicon'), 'fractions'));
  }

  /**
   * An avatar knows its people and keeps memories that wait for review.
   */
  public function testPeopleAndMemories(): void {
    $avatar = Avatar::create([
      'id' => 'family',
      'label' => 'Family helper',
      'mind' => 'scripted',
    ]);
    $avatar->setAbilities(['memories' => TRUE, 'memory_review' => TRUE]);
    $avatar->setPeopleSettings([
      'bundles' => ['person'],
      'relation_field' => 'field_relation',
      'birth_date_field' => 'field_birth_date',
      'about_field' => 'field_about',
    ]);
    $avatar->save();

    $birth = (new \DateTimeImmutable('-10 years -2 days'))->format('Y-m-d');
    $person = Node::create([
      'type' => 'person',
      'title' => 'Sami Tester',
      'field_relation' => 'son',
      'field_birth_date' => $birth,
      'field_about' => ['value' => '<p>Loves <strong>maths</strong>.</p>', 'format' => 'plain_text'],
    ]);
    $person->save();

    /** @var \Drupal\avatar\AvatarPeople $people */
    $people = \Drupal::service('avatar.people');
    $this->assertSame('Sami Tester', $people->find($avatar, 'sami')?->label());
    $about = $people->describe($avatar, $person);
    $this->assertSame('Son', $about['relation']);

    // People of another kind, without the relation field, are named by it.
    NodeType::create(['type' => 'guest', 'name' => 'Guest'])->save();
    $avatar->setPeopleSettings(['bundles' => ['person', 'guest']] + $avatar->getPeopleSettings())->save();
    $guest = Node::create(['type' => 'guest', 'title' => 'Mona Visitor']);
    $guest->save();
    $this->assertSame('Guest', $people->describe($avatar, $guest)['relation']);
    $this->assertSame('Son', $people->describe($avatar, $person)['relation']);
    $this->assertSame(10, $about['age']);
    $this->assertSame('Loves maths.', $about['about']);

    // A note the avatar makes waits for review and is not used yet.
    $memory = $people->remember($avatar, $person, 'Has a maths test on Friday.');
    $this->assertNotNull($memory);
    $this->assertFalse($memory->isPublished());
    $this->assertSame([], $people->describe($avatar, $person)['memories']);
    $this->assertSame($memory->id(), $people->remember($avatar, $person, 'Has a maths test on Friday.')->id());

    $memory->setPublished()->save();
    $this->assertSame(['Has a maths test on Friday.'], $people->describe($avatar, $person)['memories']);

    // A note from the person is approved at once.
    $this->assertTrue($people->remember($avatar, $person, 'Likes football.', 'person')->isPublished());

    // When the person goes, what the avatar remembers about them goes too.
    $person->delete();
    $memories = \Drupal::entityTypeManager()->getStorage('avatar_memory');
    $this->assertSame(0, (int) $memories->getQuery()->accessCheck(FALSE)->count()->execute());

    // When the avatar goes, what it remembers and people's copies go too.
    $this->installSchema('user', ['users_data']);
    $people->remember($avatar, $guest, 'Visits on Sundays.', 'person');
    \Drupal::service('avatar.mine')->set($avatar, 5, ['size' => 'huge']);
    $avatar->delete();
    $this->assertSame(0, (int) $memories->getQuery()->accessCheck(FALSE)->count()->execute());
    $this->assertNull(\Drupal::service('user.data')->get('avatar', 5, 'mine:family'));
  }

}
