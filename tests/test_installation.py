from importlib.metadata import version


def test_le_projet_est_installe():
    import recherche  # noqa: F401

    assert version("circe")
