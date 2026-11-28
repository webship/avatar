<?php

declare(strict_types=1);

namespace Drupal\avatar\Entity;

use Drupal\avatar\AvatarMemoryListBuilder;
use Drupal\avatar\Form\AvatarMemoryForm;
use Drupal\Component\Utility\Unicode;
use Drupal\Core\Entity\Attribute\ContentEntityType;
use Drupal\Core\Entity\ContentEntityBase;
use Drupal\Core\Entity\ContentEntityDeleteForm;
use Drupal\Core\Entity\EntityPublishedTrait;
use Drupal\Core\Entity\EntityTypeInterface;
use Drupal\Core\Entity\Routing\AdminHtmlRouteProvider;
use Drupal\Core\Field\BaseFieldDefinition;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\node\NodeInterface;
use Drupal\user\EntityOwnerTrait;
use Drupal\views\EntityViewsData;

/**
 * Defines the avatar memory content entity.
 */
#[ContentEntityType(
  id: 'avatar_memory',
  label: new TranslatableMarkup('Avatar memory'),
  label_collection: new TranslatableMarkup('Avatar memories'),
  label_singular: new TranslatableMarkup('avatar memory'),
  label_plural: new TranslatableMarkup('avatar memories'),
  entity_keys: [
    'id' => 'id',
    'uuid' => 'uuid',
    'owner' => 'uid',
    'published' => 'status',
  ],
  handlers: [
    'list_builder' => AvatarMemoryListBuilder::class,
    'views_data' => EntityViewsData::class,
    'form' => [
      'default' => AvatarMemoryForm::class,
      'add' => AvatarMemoryForm::class,
      'edit' => AvatarMemoryForm::class,
      'delete' => ContentEntityDeleteForm::class,
    ],
    'route_provider' => [
      'html' => AdminHtmlRouteProvider::class,
    ],
  ],
  links: [
    'collection' => '/admin/content/avatar-memory',
    'add-form' => '/admin/content/avatar-memory/add',
    'edit-form' => '/admin/content/avatar-memory/{avatar_memory}',
    'delete-form' => '/admin/content/avatar-memory/{avatar_memory}/delete',
  ],
  admin_permission: 'manage avatar memories',
  base_table: 'avatar_memory',
  label_count: [
    'singular' => '@count avatar memory',
    'plural' => '@count avatar memories',
  ],
)]
class AvatarMemory extends ContentEntityBase implements AvatarMemoryInterface {

  use EntityOwnerTrait;
  use EntityPublishedTrait;

  /**
   * {@inheritdoc}
   */
  public static function baseFieldDefinitions(EntityTypeInterface $entity_type): array {
    $fields = parent::baseFieldDefinitions($entity_type);
    $fields += static::ownerBaseFieldDefinitions($entity_type);
    $fields += static::publishedBaseFieldDefinitions($entity_type);

    $fields['avatar'] = BaseFieldDefinition::create('entity_reference')
      ->setLabel(new TranslatableMarkup('Avatar'))
      ->setDescription(new TranslatableMarkup('The avatar that remembers this.'))
      ->setSetting('target_type', 'avatar')
      ->setRequired(TRUE)
      ->setDisplayOptions('form', ['type' => 'options_select', 'weight' => 0])
      ->setDisplayConfigurable('form', TRUE)
      ->setDisplayConfigurable('view', TRUE);

    $fields['subject'] = BaseFieldDefinition::create('entity_reference')
      ->setLabel(new TranslatableMarkup('About'))
      ->setDescription(new TranslatableMarkup('The person this is about.'))
      ->setSetting('target_type', 'node')
      ->setRequired(TRUE)
      ->setDisplayOptions('form', [
        'type' => 'entity_reference_autocomplete',
        'weight' => 5,
      ])
      ->setDisplayOptions('view', [
        'type' => 'entity_reference_label',
        'label' => 'inline',
        'weight' => 5,
      ])
      ->setDisplayConfigurable('form', TRUE)
      ->setDisplayConfigurable('view', TRUE);

    $fields['note'] = BaseFieldDefinition::create('string_long')
      ->setLabel(new TranslatableMarkup('Note'))
      ->setDescription(new TranslatableMarkup('What to remember, in one or two short sentences.'))
      ->setRequired(TRUE)
      ->addPropertyConstraints('value', [
        'Length' => ['max' => AvatarMemoryInterface::MAX_LENGTH],
      ])
      ->setDisplayOptions('form', [
        'type' => 'string_textarea',
        'weight' => 10,
        'settings' => ['rows' => 3],
      ])
      ->setDisplayOptions('view', [
        'type' => 'basic_string',
        'label' => 'hidden',
        'weight' => 10,
      ])
      ->setDisplayConfigurable('form', TRUE)
      ->setDisplayConfigurable('view', TRUE);

    $fields['source'] = BaseFieldDefinition::create('list_string')
      ->setLabel(new TranslatableMarkup('Made by'))
      ->setSetting('allowed_values', [
        'avatar' => 'The avatar',
        'person' => 'The person',
        'editor' => 'An editor',
      ])
      ->setDefaultValue('editor')
      ->setRequired(TRUE)
      ->setDisplayOptions('form', ['type' => 'options_select', 'weight' => 15])
      ->setDisplayOptions('view', [
        'type' => 'list_default',
        'label' => 'inline',
        'weight' => 15,
      ])
      ->setDisplayConfigurable('form', TRUE)
      ->setDisplayConfigurable('view', TRUE);

    $fields['status']
      ->setLabel(new TranslatableMarkup('Approved'))
      ->setDescription(new TranslatableMarkup('Only approved memories are given to the avatar.'))
      ->setDisplayOptions('form', [
        'type' => 'boolean_checkbox',
        'settings' => ['display_label' => TRUE],
        'weight' => 20,
      ])
      ->setDisplayConfigurable('form', TRUE);

    $fields['uid']
      ->setLabel(new TranslatableMarkup('Added by'))
      ->setDescription(new TranslatableMarkup('The person who was talking, or who added it.'));

    $fields['created'] = BaseFieldDefinition::create('created')
      ->setLabel(new TranslatableMarkup('Made'))
      ->setDescription(new TranslatableMarkup('When it was made.'))
      ->setDisplayConfigurable('view', TRUE);

    return $fields;
  }

  /**
   * {@inheritdoc}
   */
  public function label(): string {
    return Unicode::truncate($this->getNote(), 80, TRUE, TRUE);
  }

  /**
   * {@inheritdoc}
   */
  public function getNote(): string {
    return (string) $this->get('note')->value;
  }

  /**
   * {@inheritdoc}
   */
  public function setNote(string $note): static {
    $this->set('note', $note);
    return $this;
  }

  /**
   * {@inheritdoc}
   */
  public function getSubject(): ?NodeInterface {
    $entity = $this->get('subject')->entity;
    return $entity instanceof NodeInterface ? $entity : NULL;
  }

  /**
   * {@inheritdoc}
   */
  public function getAvatarId(): string {
    return (string) $this->get('avatar')->target_id;
  }

  /**
   * {@inheritdoc}
   */
  public function getSource(): string {
    return (string) $this->get('source')->value;
  }

  /**
   * {@inheritdoc}
   */
  public function getCreatedTime(): int {
    return (int) $this->get('created')->value;
  }

}
