<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Entity\EntityFieldManagerInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Render\RendererInterface;
use Drupal\node\NodeInterface;

/**
 * The content an avatar may look up and read: homework, policies, answers.
 *
 * It finds and reads only published content of the avatar's knowledge
 * content types that the person talking may see, and reads it as they would
 * on its page.
 */
final class AvatarKnowledge {

  /**
   * The most characters of an item a mind reads at once.
   */
  public const MAX_TEXT = 4000;

  /**
   * The field types searched for words, besides the title.
   */
  private const TEXT_TYPES = ['text', 'text_long', 'text_with_summary', 'string_long'];

  /**
   * Constructs the service.
   */
  public function __construct(
    private readonly EntityTypeManagerInterface $entityTypeManager,
    private readonly EntityFieldManagerInterface $entityFieldManager,
    private readonly RendererInterface $renderer,
  ) {}

  /**
   * Finds the content an avatar may read that has some words in it.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar.
   * @param string $words
   *   What to look for; without words, the newest content.
   * @param int $limit
   *   The most items, up to ten.
   *
   * @return array<int, array{id: int, type: string, title: string, url: string, summary: string}>
   *   The matches, the most recently changed first.
   */
  public function search(AvatarInterface $avatar, string $words, int $limit = 5): array {
    $bundles = $avatar->getKnowledgeSettings()['bundles'];
    if (!$bundles) {
      return [];
    }
    $query = $this->entityTypeManager->getStorage('node')->getQuery()
      ->accessCheck(TRUE)
      ->condition('type', $bundles, 'IN')
      ->condition('status', 1)
      ->sort('changed', 'DESC')
      ->range(0, max(1, min(10, $limit)));
    $words = array_slice(array_values(array_filter(
      preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($words)) ?: [],
      static fn (string $word): bool => mb_strlen($word) >= 3,
    )), 0, 6);
    if ($words) {
      $any = $query->orConditionGroup();
      $fields = $this->textFields($bundles);
      foreach ($words as $word) {
        $any->condition('title', $word, 'CONTAINS');
        foreach ($fields as $field) {
          $any->condition($field . '.value', $word, 'CONTAINS');
        }
      }
      $query->condition($any);
    }
    $found = [];
    foreach ($this->entityTypeManager->getStorage('node')->loadMultiple($query->execute()) as $node) {
      $found[] = $this->describe($node) + ['summary' => mb_substr($this->text($node), 0, 300)];
    }
    return $found;
  }

  /**
   * Reads one item an avatar may read, as people see it on its page.
   *
   * @return array{id: int, type: string, title: string, url: string, text: string}|null
   *   The item, or NULL when it is not one the avatar and the person may read.
   */
  public function read(AvatarInterface $avatar, int|string $id): ?array {
    $node = is_numeric($id) ? $this->entityTypeManager->getStorage('node')->load($id) : NULL;
    if (!$node instanceof NodeInterface
      || !in_array($node->bundle(), $avatar->getKnowledgeSettings()['bundles'], TRUE)
      || !$node->isPublished()
      || !$node->access('view')) {
      return NULL;
    }
    return $this->describe($node) + ['text' => mb_substr($this->text($node), 0, self::MAX_TEXT)];
  }

  /**
   * Returns what identifies an item.
   */
  private function describe(NodeInterface $node): array {
    return [
      'id' => (int) $node->id(),
      'type' => (string) ($node->get('type')->entity?->label() ?? $node->bundle()),
      'title' => (string) $node->label(),
      'url' => $node->toUrl()->toString(),
    ];
  }

  /**
   * Returns the plain text of an item, as its page shows it: "Label: value".
   *
   * Each field of its full display, in order and formatted as there, that the
   * current user may see.
   */
  private function text(NodeInterface $node): string {
    $display = EntityViewDisplay::collectRenderDisplay($node, 'full');
    $components = $display->getComponents();
    uasort($components, static fn (array $a, array $b): int => ($a['weight'] ?? 0) <=> ($b['weight'] ?? 0));
    $lines = [];
    foreach ($components as $name => $options) {
      // The title, author and date are not the content of a page: base
      // fields stay out, the item's title comes with it anyway.
      if (!$node->hasField($name)
        || $node->getFieldDefinition($name)->getFieldStorageDefinition()->isBaseField()
        || $node->get($name)->isEmpty()
        || !$node->get($name)->access('view')) {
        continue;
      }
      $build = $node->get($name)->view(['label' => 'hidden'] + $options);
      $html = (string) $this->renderer->renderInIsolation($build);
      $html = (string) preg_replace('#</(p|div|li|h[1-6]|tr)>|<br\s*/?>#i', "\$0\n", $html);
      $value = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5);
      $value = trim((string) preg_replace(['/[ \t]+/', '/\s*\n\s*/'], [' ', "\n"], $value));
      if ($value !== '') {
        $lines[] = $node->get($name)->getFieldDefinition()->getLabel() . ': ' . $value;
      }
    }
    return implode("\n", $lines);
  }

  /**
   * Returns the names of the text fields of some content types.
   *
   * @return string[]
   *   Field names.
   */
  private function textFields(array $bundles): array {
    $names = [];
    foreach ($bundles as $bundle) {
      foreach ($this->entityFieldManager->getFieldDefinitions('node', $bundle) as $name => $definition) {
        if (str_starts_with($name, 'field_') || $name === 'body') {
          if (in_array($definition->getType(), self::TEXT_TYPES, TRUE)) {
            $names[$name] = $name;
          }
        }
      }
    }
    return array_values($names);
  }

}
