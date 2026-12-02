<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\avatar\Entity\AvatarMemoryInterface;
use Drupal\Component\Datetime\TimeInterface;
use Drupal\Component\Utility\Unicode;
use Drupal\Core\Entity\EntityStorageInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Session\AccountProxyInterface;
use Drupal\node\NodeInterface;

/**
 * The people an avatar knows, and what it remembers about them.
 *
 * People are nodes of the content types an avatar is told about (a family
 * member, a teacher, a researcher...). Lists respect the access of the person
 * who is talking, so an avatar never tells someone about a profile they may
 * not see.
 */
class AvatarPeople {

  /**
   * Constructs the service.
   */
  public function __construct(
    protected EntityTypeManagerInterface $entityTypeManager,
    protected TimeInterface $time,
    protected AccountProxyInterface $currentUser,
  ) {}

  /**
   * Returns the people an avatar knows, by name.
   *
   * @return \Drupal\node\NodeInterface[]
   *   Published people the current user may see.
   */
  public function list(AvatarInterface $avatar, int $limit = 50): array {
    $bundles = $avatar->getPeopleSettings()['bundles'];
    if (!$bundles) {
      return [];
    }
    $ids = $this->nodeStorage()->getQuery()
      ->accessCheck(TRUE)
      ->condition('type', $bundles, 'IN')
      ->condition('status', 1)
      ->sort('title')
      ->range(0, $limit)
      ->execute();
    return $this->nodeStorage()->loadMultiple($ids);
  }

  /**
   * Loads one person of this avatar's people, if the current user may see it.
   */
  public function load(AvatarInterface $avatar, int|string $id): ?NodeInterface {
    $node = $this->nodeStorage()->load($id);
    if (!$node instanceof NodeInterface || !in_array($node->bundle(), $avatar->getPeopleSettings()['bundles'], TRUE)) {
      return NULL;
    }
    return $node->access('view') ? $node : NULL;
  }

  /**
   * Finds a person by name: the whole name, or a first name only one has.
   */
  public function find(AvatarInterface $avatar, string $name): ?NodeInterface {
    $needle = $this->fold($name);
    if ($needle === '') {
      return NULL;
    }
    $people = $this->list($avatar, 500);
    foreach ($people as $person) {
      if ($this->fold($person->label()) === $needle) {
        return $person;
      }
    }
    $matches = array_filter($people, fn (NodeInterface $person) => str_starts_with($this->fold($person->label()) . ' ', $needle . ' '));
    return count($matches) === 1 ? reset($matches) : NULL;
  }

  /**
   * Whether a field of a person is there and the current user may see it.
   *
   * The avatar only tells what the person talking to it could read on the
   * page themselves.
   */
  protected function readable(NodeInterface $person, string $field): bool {
    return $field !== '' && $person->hasField($field) && $person->get($field)->access('view');
  }

  /**
   * Returns a person's age in whole years, from a birth date or an age field.
   */
  public function age(AvatarInterface $avatar, NodeInterface $person): ?int {
    $field = $avatar->getPeopleSettings()['birth_date_field'];
    if (!$this->readable($person, $field) || $person->get($field)->isEmpty()) {
      return NULL;
    }
    $value = $person->get($field)->first()->getValue()['value'] ?? NULL;
    $type = $person->getFieldDefinition($field)->getType();
    if (in_array($type, ['integer', 'decimal', 'float'], TRUE)) {
      $age = (int) $value;
      return $age >= 0 && $age <= 130 ? $age : NULL;
    }
    if ($value === NULL || $value === '') {
      return NULL;
    }
    try {
      $birth = is_numeric($value)
        ? (new \DateTimeImmutable())->setTimestamp((int) $value)
        : new \DateTimeImmutable(substr((string) $value, 0, 10));
    }
    catch (\Exception) {
      return NULL;
    }
    $now = (new \DateTimeImmutable())->setTimestamp($this->time->getRequestTime());
    return $birth <= $now ? $birth->diff($now)->y : NULL;
  }

  /**
   * Returns how a person is related, or their role, as people read it.
   *
   * An avatar may know people of several kinds (students and staff): a
   * person whose content type has no relation field is named by their kind,
   * the content type ("Student").
   */
  public function relation(AvatarInterface $avatar, NodeInterface $person): string {
    $field = $avatar->getPeopleSettings()['relation_field'];
    if ($field !== '' && !$person->hasField($field)) {
      return (string) ($person->get('type')->entity?->label() ?? '');
    }
    if (!$this->readable($person, $field) || $person->get($field)->isEmpty()) {
      return '';
    }
    $items = $person->get($field);
    $definition = $items->getFieldDefinition();
    $type = $definition->getType();
    $allowed = str_starts_with($type, 'list_') ? options_allowed_values($definition->getFieldStorageDefinition(), $person) : [];
    $labels = [];
    foreach ($items as $item) {
      if ($allowed) {
        $labels[] = (string) ($allowed[$item->value] ?? $item->value);
      }
      elseif ($type === 'entity_reference') {
        $labels[] = $item->entity ? (string) $item->entity->label() : '';
      }
      else {
        $labels[] = (string) $item->value;
      }
    }
    return implode(', ', array_filter($labels));
  }

  /**
   * Returns a short plain-text "about" for a person.
   */
  public function about(AvatarInterface $avatar, NodeInterface $person): string {
    $field = $avatar->getPeopleSettings()['about_field'];
    if (!$this->readable($person, $field) || $person->get($field)->isEmpty()) {
      return '';
    }
    $text = html_entity_decode(strip_tags((string) $person->get($field)->value), ENT_QUOTES | ENT_HTML5);
    return Unicode::truncate(trim((string) preg_replace('/\s+/u', ' ', $text)), 600, TRUE, TRUE);
  }

  /**
   * Returns what an avatar remembers about a person, oldest first.
   *
   * @return \Drupal\avatar\Entity\AvatarMemoryInterface[]
   *   The memories.
   */
  public function memories(AvatarInterface $avatar, NodeInterface $person, int $limit = 10, bool $approved_only = TRUE): array {
    // The avatar reads its own memories whoever is talking; who may see and
    // change them on the site is the "manage avatar memories" permission.
    $query = $this->memoryStorage()->getQuery()
      ->accessCheck(FALSE)
      ->condition('avatar', $avatar->id())
      ->condition('subject', $person->id())
      ->sort('created', 'DESC')
      ->sort('id', 'DESC')
      ->range(0, $limit);
    if ($approved_only) {
      $query->condition('status', 1);
    }
    return array_reverse($this->memoryStorage()->loadMultiple($query->execute()));
  }

  /**
   * Describes a person for a mind: name, relation, age, about and memories.
   */
  public function describe(AvatarInterface $avatar, NodeInterface $person, int $memories = 10): array {
    return [
      'id' => (int) $person->id(),
      'name' => (string) $person->label(),
      'relation' => $this->relation($avatar, $person),
      'age' => $this->age($avatar, $person),
      'about' => $this->about($avatar, $person),
      'memories' => $avatar->getAbility('memories')
        ? array_map(fn (AvatarMemoryInterface $memory) => $memory->getNote(), $this->memories($avatar, $person, $memories))
        : [],
    ];
  }

  /**
   * Keeps something about a person.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar that remembers.
   * @param \Drupal\node\NodeInterface $person
   *   Who it is about.
   * @param string $note
   *   What to remember.
   * @param string $source
   *   Who made it: one of AvatarMemoryInterface::SOURCES.
   *
   * @return \Drupal\avatar\Entity\AvatarMemoryInterface|null
   *   The memory, an existing one with the same note, or NULL when the avatar
   *   does not remember people or the note is empty.
   */
  public function remember(AvatarInterface $avatar, NodeInterface $person, string $note, string $source = 'avatar'): ?AvatarMemoryInterface {
    if (!$avatar->getAbility('memories')) {
      return NULL;
    }
    $note = Unicode::truncate(trim((string) preg_replace('/\s+/u', ' ', strip_tags($note))), AvatarMemoryInterface::MAX_LENGTH, TRUE, TRUE);
    if (mb_strlen($note) < 3) {
      return NULL;
    }
    $existing = $this->memoryStorage()->getQuery()
      ->accessCheck(FALSE)
      ->condition('avatar', $avatar->id())
      ->condition('subject', $person->id())
      ->condition('note', $note)
      ->range(0, 1)
      ->execute();
    if ($existing) {
      /** @var \Drupal\avatar\Entity\AvatarMemoryInterface */
      return $this->memoryStorage()->load(reset($existing));
    }
    $source = in_array($source, AvatarMemoryInterface::SOURCES, TRUE) ? $source : 'avatar';
    /** @var \Drupal\avatar\Entity\AvatarMemoryInterface $memory */
    $memory = $this->memoryStorage()->create([
      'avatar' => $avatar->id(),
      'subject' => $person->id(),
      'note' => $note,
      'source' => $source,
      'status' => !($source === 'avatar' && $avatar->getAbility('memory_review')),
      'uid' => $this->currentUser->id(),
    ]);
    $memory->save();
    return $memory;
  }

  /**
   * Adds a person, if the current user may create people.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar that met them.
   * @param string $name
   *   Their name.
   * @param array $values
   *   Optional "relation" (a value or label of the relation field) and "age"
   *   (kept only when the age field holds a number).
   */
  public function add(AvatarInterface $avatar, string $name, array $values = []): ?NodeInterface {
    $name = Unicode::truncate(trim(strip_tags($name)), 120, TRUE);
    if ($name === '') {
      return NULL;
    }
    $settings = $avatar->getPeopleSettings();
    $access = $this->entityTypeManager->getAccessControlHandler('node');
    foreach ($settings['bundles'] as $bundle) {
      if (!$access->createAccess($bundle)) {
        continue;
      }
      /** @var \Drupal\node\NodeInterface $node */
      $node = $this->nodeStorage()->create([
        'type' => $bundle,
        'title' => $name,
        'uid' => $this->currentUser->id(),
      ]);
      $relation = $settings['relation_field'];
      if (!empty($values['relation']) && $relation !== '' && $node->hasField($relation)) {
        $definition = $node->getFieldDefinition($relation);
        if (str_starts_with($definition->getType(), 'list_')) {
          $wanted = mb_strtolower((string) $values['relation']);
          foreach (options_allowed_values($definition->getFieldStorageDefinition(), $node) as $key => $label) {
            if (mb_strtolower((string) $key) === $wanted || mb_strtolower((string) $label) === $wanted) {
              $node->set($relation, $key);
              break;
            }
          }
        }
        elseif (in_array($definition->getType(), ['string', 'string_long'], TRUE)) {
          $node->set($relation, Unicode::truncate((string) $values['relation'], 60, TRUE));
        }
      }
      $age_field = $settings['birth_date_field'];
      if (isset($values['age']) && $age_field !== '' && $node->hasField($age_field)
        && $node->getFieldDefinition($age_field)->getType() === 'integer') {
        $age = (int) $values['age'];
        if ($age > 0 && $age <= 130) {
          $node->set($age_field, $age);
        }
      }
      $node->save();
      return $node;
    }
    return NULL;
  }

  /**
   * Folds a name for comparing: lower case, single spaces, no accents.
   */
  protected function fold(string $name): string {
    $name = mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', $name)));
    if (class_exists(\Transliterator::class)) {
      $transliterator = \Transliterator::create('NFD; [:Nonspacing Mark:] Remove; NFC');
      if ($transliterator) {
        $name = (string) $transliterator->transliterate($name);
      }
    }
    return $name;
  }

  /**
   * Returns the node storage.
   */
  protected function nodeStorage(): EntityStorageInterface {
    return $this->entityTypeManager->getStorage('node');
  }

  /**
   * Returns the avatar memory storage.
   */
  protected function memoryStorage(): EntityStorageInterface {
    return $this->entityTypeManager->getStorage('avatar_memory');
  }

}
