from django.contrib import admin
from .models import (
    KMCollection,
    KMArticle,
    KMRevision,
    KMRelationship,
    KMDocument,
    KMReadingHistory,
    KMFavorite,
)


@admin.register(KMCollection)
class KMCollectionAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'parent', 'visibility', 'display_order')
    prepopulated_fields = {'slug': ('name',)}
    search_fields = ('name', 'description')


@admin.register(KMArticle)
class KMArticleAdmin(admin.ModelAdmin):
    list_display = ('title', 'record_type', 'product_slug', 'status', 'version', 'is_verified', 'is_pinned')
    list_filter = ('record_type', 'product_slug', 'status', 'is_verified', 'is_pinned', 'visibility')
    search_fields = ('title', 'summary', 'slug')
    prepopulated_fields = {'slug': ('title',)}


@admin.register(KMRevision)
class KMRevisionAdmin(admin.ModelAdmin):
    list_display = ('article', 'version', 'created_by', 'created_at')
    readonly_fields = ('article', 'version', 'title', 'summary', 'content', 'metadata', 'created_by', 'change_summary', 'created_at')


@admin.register(KMRelationship)
class KMRelationshipAdmin(admin.ModelAdmin):
    list_display = ('source_article', 'relationship_type', 'target_article', 'created_at')


@admin.register(KMDocument)
class KMDocumentAdmin(admin.ModelAdmin):
    list_display = ('title', 'file_type', 'file_size', 'article', 'uploaded_by', 'created_at')
